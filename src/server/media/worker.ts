import { createHash } from 'node:crypto';
import type { AssetRecord } from '../domain';
import { NotFoundError } from '../errors';
import type { Store } from '../store';
import { processAudio, type AudioProcessResult } from './audio-processor';
import { processImage, type ImageFormat, type ImageProcessResult } from './image-processor';
import { mimeMatches, sniff } from './sniff';
import type { StorageAdapter } from './storage';

export type ImageProcessor = (
  buffer: Buffer,
  options?: { widths?: number[]; formats?: ImageFormat[] },
) => Promise<ImageProcessResult>;

export type AudioProcessor = (buffer: Buffer) => Promise<AudioProcessResult>;

export interface MediaWorkerDeps {
  store: Store;
  storage: StorageAdapter;
  imageProcessor?: ImageProcessor;
  audioProcessor?: AudioProcessor;
  widths?: number[];
  formats?: ImageFormat[];
}

const IMAGE_EXTENSION: Record<string, string> = {
  avif: 'avif',
  webp: 'webp',
  jpeg: 'jpg',
};

export class MediaWorker {
  private readonly store: Store;
  private readonly storage: StorageAdapter;
  private readonly imageProcessor: ImageProcessor;
  private readonly audioProcessor: AudioProcessor;
  private readonly widths?: number[];
  private readonly formats?: ImageFormat[];

  constructor(deps: MediaWorkerDeps) {
    this.store = deps.store;
    this.storage = deps.storage;
    this.imageProcessor = deps.imageProcessor ?? processImage;
    this.audioProcessor = deps.audioProcessor ?? processAudio;
    this.widths = deps.widths;
    this.formats = deps.formats;
  }

  async process(assetId: string): Promise<AssetRecord> {
    const asset = await this.store.findAsset(assetId);
    if (!asset || !asset.albumId) throw new NotFoundError();

    if (asset.status === 'READY') return asset;

    await this.store.updateAsset(asset.id, {
      status: 'PROCESSING',
      attempts: asset.attempts + 1,
      error: null,
    });

    try {
      const original = await this.storage.get(asset.storageKey);
      const detected = sniff(original);

      if (!detected || detected.kind !== asset.kind || !mimeMatches(asset.mime, detected.mime)) {
        throw new Error('O conteúdo do arquivo não corresponde ao tipo declarado.');
      }

      const checksum = createHash('sha256').update(original).digest('hex');
      if (asset.checksum && asset.checksum.toLowerCase() !== checksum) {
        throw new Error('O checksum do arquivo não confere com o enviado.');
      }

      await this.store.updateAsset(asset.id, { checksum });

      if (asset.kind === 'IMAGE') {
        const result = await this.imageProcessor(original, {
          widths: this.widths,
          formats: this.formats,
        });

        for (const variant of result.variants) {
          const extension = IMAGE_EXTENSION[variant.format] ?? variant.format;
          const key = `${asset.storageKey}.variants/${variant.label}.${extension}`;
          await this.storage.put(key, variant.data, `image/${variant.format}`);
          await this.store.upsertVariant({
            assetId: asset.id,
            label: variant.label,
            format: variant.format,
            width: variant.width,
            height: variant.height,
            storageKey: key,
            bytes: variant.data.length,
          });
        }

        return this.finish(asset, {
          status: 'READY',
          width: result.width,
          height: result.height,
          blurhash: result.blurhash,
          phash: result.phash,
          error: null,
          processedAt: new Date(),
        });
      }

      const result = await this.audioProcessor(original);

      for (const variant of result.variants) {
        const key = `${asset.storageKey}.variants/${variant.label}.${variant.format}`;
        const contentType = variant.format === 'm4a' ? 'audio/mp4' : 'audio/ogg';
        await this.storage.put(key, variant.data, contentType);
        await this.store.upsertVariant({
          assetId: asset.id,
          label: variant.label,
          format: variant.format,
          width: null,
          height: null,
          storageKey: key,
          bytes: variant.data.length,
        });
      }

      return this.finish(asset, {
        status: 'READY',
        durationMs: result.durationMs,
        waveform: result.waveform,
        error: null,
        processedAt: new Date(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha ao processar mídia.';
      await this.store.updateAsset(asset.id, {
        status: 'FAILED',
        error: message.slice(0, 500),
      });
      throw error;
    }
  }

  private async finish(
    asset: AssetRecord,
    patch: Parameters<Store['updateAsset']>[1],
  ): Promise<AssetRecord> {
    const updated = await this.store.updateAsset(asset.id, patch);

    await this.store.appendAudit({
      actorType: 'SYSTEM',
      albumId: asset.albumId,
      action: 'asset.processed',
      entityType: 'Asset',
      entityId: asset.id,
      metadata: { kind: asset.kind, status: patch.status ?? 'unknown' },
    });

    return updated;
  }
}
