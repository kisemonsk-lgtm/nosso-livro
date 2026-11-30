import { randomUUID } from 'node:crypto';
import { authenticateEdit } from '../auth';
import type { AssetRecord, AssetVariantRecord } from '../domain';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import type { MediaQueue } from '../media/queue';
import { EXTENSION_BY_MIME, kindForMime, mimeMatches, normalizeMime, sniff } from '../media/sniff';
import type { StorageAdapter } from '../media/storage';
import type { AssetPresignInput } from '../schemas';
import type { Store } from '../store';

export interface MediaLimits {
  maxImageBytes: number;
  maxAudioBytes: number;
  maxImagesPerAlbum: number;
  maxAudioPerAlbum: number;
}

export const DEFAULT_MEDIA_LIMITS: MediaLimits = {
  maxImageBytes: 15 * 1024 * 1024,
  maxAudioBytes: 50 * 1024 * 1024,
  maxImagesPerAlbum: 400,
  maxAudioPerAlbum: 20,
};

export interface MediaServiceDeps {
  store: Store;
  storage: StorageAdapter;
  queue: MediaQueue;
  secret: string;
  bucket: string;
  presignTtlSeconds: number;
  limits?: Partial<MediaLimits>;
  now?: () => Date;
}

export interface PresignResult {
  asset: AssetRecord;
  upload: {
    url: string;
    method: 'PUT';
    headers: Record<string, string>;
  };
  expiresAt: string;
}

export interface AssetVariantView {
  label: string;
  format: string;
  width: number | null;
  height: number | null;
  bytes: number;
  url: string;
}

export interface AssetView {
  id: string;
  albumId: string | null;
  kind: AssetRecord['kind'];
  status: AssetRecord['status'];
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  blurhash: string | null;
  phash: string | null;
  waveform: unknown;
  attempts: number;
  error: string | null;
  processedAt: string | null;
  createdAt: string;
  variants: AssetVariantView[];
}

export class MediaService {
  private readonly store: Store;
  private readonly storage: StorageAdapter;
  private readonly queue: MediaQueue;
  private readonly secret: string;
  private readonly bucket: string;
  private readonly ttl: number;
  private readonly limits: MediaLimits;
  private readonly now: () => Date;

  constructor(deps: MediaServiceDeps) {
    this.store = deps.store;
    this.storage = deps.storage;
    this.queue = deps.queue;
    this.secret = deps.secret;
    this.bucket = deps.bucket;
    this.ttl = deps.presignTtlSeconds;
    this.limits = { ...DEFAULT_MEDIA_LIMITS, ...deps.limits };
    this.now = deps.now ?? (() => new Date());
  }

  private async authenticate(albumId: string, token: string | null) {
    return authenticateEdit(this.store, albumId, token, this.secret);
  }

  private maxBytes(kind: 'IMAGE' | 'AUDIO'): number {
    return kind === 'IMAGE' ? this.limits.maxImageBytes : this.limits.maxAudioBytes;
  }

  async presign(
    albumId: string,
    token: string | null,
    input: AssetPresignInput,
  ): Promise<PresignResult> {
    const album = await this.authenticate(albumId, token);

    const mime = normalizeMime(input.mime);
    const kind = kindForMime(mime);

    if (!kind) throw new ValidationError({ mime: 'Formato não suportado.' });
    if (kind !== input.kind) {
      throw new ValidationError({ kind: 'O tipo declarado não corresponde ao MIME.' });
    }

    const max = this.maxBytes(kind);
    if (input.bytes > max) {
      throw new ValidationError({
        bytes: `Máximo de ${Math.floor(max / (1024 * 1024))} MB para ${kind === 'IMAGE' ? 'imagem' : 'áudio'}.`,
      });
    }

    const count = await this.store.countAssets(album.id, kind);
    const cap = kind === 'IMAGE' ? this.limits.maxImagesPerAlbum : this.limits.maxAudioPerAlbum;
    if (count >= cap) {
      throw new ConflictError('asset_limit', 'Limite de arquivos deste tipo atingido.');
    }

    const extension = EXTENSION_BY_MIME[mime] ?? 'bin';
    const storageKey = `albums/${album.id}/${kind.toLowerCase()}/${randomUUID()}.${extension}`;

    const asset = await this.store.createAsset({
      albumId: album.id,
      kind,
      bucket: this.bucket,
      storageKey,
      originalName: input.filename ?? null,
      mime,
      bytes: input.bytes,
    });

    const upload = await this.storage.presignPut(storageKey, mime, this.ttl);

    return {
      asset,
      upload,
      expiresAt: new Date(this.now().getTime() + this.ttl * 1000).toISOString(),
    };
  }

  async commit(assetId: string, token: string | null, checksum?: string): Promise<AssetRecord> {
    const asset = await this.store.findAsset(assetId);
    if (!asset || !asset.albumId) throw new NotFoundError();

    await this.authenticate(asset.albumId, token);

    if (asset.status === 'READY') return asset;

    const info = await this.storage.head(asset.storageKey);
    if (!info) {
      throw new ValidationError({ upload: 'Envio não encontrado no storage.' });
    }

    const max = this.maxBytes(asset.kind);
    if (info.size > max || info.size <= 0) {
      await this.storage.delete(asset.storageKey);
      await this.store.updateAsset(asset.id, {
        status: 'FAILED',
        error: 'Tamanho do arquivo fora do permitido.',
      });
      throw new ValidationError({ bytes: 'Tamanho do arquivo fora do permitido.' });
    }

    const head = await this.storage.getRange(asset.storageKey, 0, 63);
    const detected = sniff(head);

    if (!detected || detected.kind !== asset.kind || !mimeMatches(asset.mime, detected.mime)) {
      await this.storage.delete(asset.storageKey);
      await this.store.updateAsset(asset.id, {
        status: 'FAILED',
        error: 'Conteúdo não corresponde ao tipo declarado.',
      });
      throw new ValidationError({ file: 'O arquivo não é do tipo declarado.' });
    }

    const updated = await this.store.updateAsset(asset.id, {
      mime: normalizeMime(detected.mime),
      bytes: info.size,
      checksum: checksum ?? null,
      status: 'PENDING',
      error: null,
    });

    this.queue.enqueue(asset.id);
    return updated;
  }

  async retry(assetId: string, token: string | null): Promise<AssetRecord> {
    const asset = await this.store.findAsset(assetId);
    if (!asset || !asset.albumId) throw new NotFoundError();

    await this.authenticate(asset.albumId, token);

    if (asset.status === 'READY') return asset;

    const updated = await this.store.updateAsset(asset.id, {
      status: 'PENDING',
      error: null,
    });

    this.queue.enqueue(asset.id);
    return updated;
  }

  async get(assetId: string, token: string | null): Promise<AssetView> {
    const asset = await this.store.findAsset(assetId);
    if (!asset || !asset.albumId) throw new NotFoundError();

    await this.authenticate(asset.albumId, token);
    return this.view(asset);
  }

  async getRecord(assetId: string, token: string | null): Promise<AssetRecord> {
    const asset = await this.store.findAsset(assetId);
    if (!asset || !asset.albumId) throw new NotFoundError();

    await this.authenticate(asset.albumId, token);
    return asset;
  }

  async list(albumId: string, token: string | null): Promise<AssetView[]> {
    await this.authenticate(albumId, token);
    const assets = await this.store.listAssets(albumId);
    return Promise.all(assets.map((asset) => this.view(asset)));
  }

  private async view(asset: AssetRecord): Promise<AssetView> {
    const variants = await this.store.listVariants(asset.id);
    const withUrls = await Promise.all(
      variants.map(async (variant: AssetVariantRecord) => ({
        label: variant.label,
        format: variant.format,
        width: variant.width,
        height: variant.height,
        bytes: variant.bytes,
        url: await this.storage.presignGet(variant.storageKey, this.ttl),
      })),
    );

    return {
      id: asset.id,
      albumId: asset.albumId,
      kind: asset.kind,
      status: asset.status,
      mime: asset.mime,
      bytes: asset.bytes,
      width: asset.width,
      height: asset.height,
      durationMs: asset.durationMs,
      blurhash: asset.blurhash,
      phash: asset.phash,
      waveform: asset.waveform,
      attempts: asset.attempts,
      error: asset.error,
      processedAt: asset.processedAt?.toISOString() ?? null,
      createdAt: asset.createdAt.toISOString(),
      variants: withUrls,
    };
  }
}
