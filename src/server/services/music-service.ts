import { authenticateEdit } from '../auth';
import type { AlbumRecord, AlbumTrackRecord, MusicTrackRecord } from '../domain';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import { clipAudio as defaultClipAudio } from '../media/audio-processor';
import type { StorageAdapter } from '../media/storage';
import type { AlbumTrackAddInput, AlbumTrackUpdateInput, MusicReorderInput } from '../schemas';
import type { Store } from '../store';

export interface MusicLimits {
  maxTracksPerAlbum: number;
  maxClipMs: number;
}

export const DEFAULT_MUSIC_LIMITS: MusicLimits = {
  maxTracksPerAlbum: 5,
  maxClipMs: 30_000,
};

export type ClipGenerator = (
  buffer: Buffer,
  startMs: number,
  endMs: number,
) => Promise<{ data: Buffer; format: string }>;

export interface MusicServiceDeps {
  store: Store;
  storage: StorageAdapter;
  secret: string;
  presignTtlSeconds: number;
  limits?: Partial<MusicLimits>;
  clipAudio?: ClipGenerator;
  now?: () => Date;
}

export interface CatalogTrackView {
  id: string;
  title: string;
  artist: string;
  license: string;
  licenseUrl: string | null;
  durationMs: number;
  clipMs: number;
}

export type MusicSource = 'catalog' | 'upload';

export interface AlbumTrackView {
  id: string;
  order: number;
  source: MusicSource;
  trackId: string | null;
  assetId: string | null;
  title: string;
  artist: string | null;
  license: string;
  licenseUrl: string | null;
  durationMs: number | null;
  startMs: number;
  endMs: number;
  clipMs: number;
  gainDb: number;
  fadeInMs: number;
  fadeOutMs: number;
  url: string | null;
  available: boolean;
}

interface TrackSource {
  storageKey: string;
  durationMs: number;
  title: string;
  artist: string;
  license: string;
  licenseUrl: string | null;
}

const UPLOAD_LICENSE = 'Conteúdo enviado pelo criador';
const UPLOAD_ARTIST = 'Enviado pelo criador';

/**
 * Catálogo curado + seleção de faixas por álbum. Cada seleção gera um clipe
 * próprio de até 30 s; a URL assinada aponta para o clipe, nunca para a
 * faixa inteira. Uploads exigem confirmação explícita de responsabilidade.
 */
export class MusicService {
  private readonly store: Store;
  private readonly storage: StorageAdapter;
  private readonly secret: string;
  private readonly ttl: number;
  private readonly limits: MusicLimits;
  private readonly clip: ClipGenerator;

  constructor(deps: MusicServiceDeps) {
    this.store = deps.store;
    this.storage = deps.storage;
    this.secret = deps.secret;
    this.ttl = deps.presignTtlSeconds;
    this.limits = { ...DEFAULT_MUSIC_LIMITS, ...deps.limits };
    this.clip = deps.clipAudio ?? defaultClipAudio;
  }

  private auth(albumId: string, token: string | null): Promise<AlbumRecord> {
    return authenticateEdit(this.store, albumId, token, this.secret);
  }

  async catalog(): Promise<CatalogTrackView[]> {
    const tracks = await this.store.listMusicTracks({ activeOnly: true });
    return tracks.map((track) => this.catalogView(track));
  }

  private catalogView(track: MusicTrackRecord): CatalogTrackView {
    return {
      id: track.id,
      title: track.title,
      artist: track.artist,
      license: track.license,
      licenseUrl: track.licenseUrl,
      durationMs: track.durationMs,
      clipMs: Math.min(track.durationMs, this.limits.maxClipMs),
    };
  }

  async list(albumId: string, token: string | null): Promise<AlbumTrackView[]> {
    await this.auth(albumId, token);
    const tracks = await this.store.listAlbumTracks(albumId);
    return Promise.all(tracks.map((track) => this.view(track)));
  }

  async add(
    albumId: string,
    token: string | null,
    input: AlbumTrackAddInput,
  ): Promise<AlbumTrackView> {
    const album = await this.auth(albumId, token);
    const existing = await this.store.listAlbumTracks(album.id);

    if (existing.length >= this.limits.maxTracksPerAlbum) {
      throw new ConflictError(
        'track_limit',
        `Este álbum já tem ${this.limits.maxTracksPerAlbum} faixas.`,
      );
    }

    const source = await this.resolveSourceForAdd(album, input, existing);
    const clip = this.normalizeClip(input, source.durationMs);
    const order = existing.reduce((max, track) => Math.max(max, track.order), -1) + 1;

    const created = await this.store.createAlbumTrack({
      albumId: album.id,
      trackId: input.trackId ?? null,
      assetId: input.assetId ?? null,
      title: source.title,
      artist: source.artist,
      license: source.license,
      licenseUrl: source.licenseUrl,
      order,
      gainDb: input.gainDb,
      startMs: clip.startMs,
      endMs: clip.endMs,
      fadeInMs: input.fadeInMs,
      fadeOutMs: input.fadeOutMs,
    });

    let withClip: AlbumTrackRecord;
    try {
      const clipKey = await this.makeClip(album.id, created.id, source.storageKey, clip);
      withClip = (await this.store.updateAlbumTrack(album.id, created.id, { clipKey })) ?? created;
    } catch (error) {
      await this.store.deleteAlbumTrack(album.id, created.id);
      throw error;
    }

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'music.add',
      entityType: 'AlbumTrack',
      entityId: created.id,
      metadata: {
        source: input.trackId ? 'catalog' : 'upload',
        clipMs: clip.endMs - clip.startMs,
      },
    });

    return this.view(withClip);
  }

  private async resolveSourceForAdd(
    album: AlbumRecord,
    input: AlbumTrackAddInput,
    existing: AlbumTrackRecord[],
  ): Promise<TrackSource> {
    if (input.trackId) {
      const track = await this.store.findMusicTrack(input.trackId);
      if (!track || !track.active) {
        throw new ValidationError({ trackId: 'Faixa não encontrada no catálogo.' });
      }
      if (existing.some((item) => item.trackId === track.id)) {
        throw new ConflictError('duplicate_track', 'Esta faixa já está no álbum.');
      }

      return {
        storageKey: track.audioKey,
        durationMs: track.durationMs,
        title: track.title,
        artist: track.artist,
        license: track.license,
        licenseUrl: track.licenseUrl,
      };
    }

    const assetId = input.assetId as string;
    const asset = await this.store.findAsset(assetId);
    if (!asset || asset.albumId !== album.id) {
      throw new ValidationError({ assetId: 'Áudio não pertence a este álbum.' });
    }
    if (asset.kind !== 'AUDIO') {
      throw new ValidationError({ assetId: 'O arquivo precisa ser um áudio.' });
    }
    if (asset.status !== 'READY') {
      throw new ConflictError('asset_not_ready', 'O áudio ainda está sendo processado.');
    }
    if (input.rightsConfirmed !== true) {
      throw new ValidationError({
        rightsConfirmed: 'Confirme que você tem direito de usar este áudio.',
      });
    }
    if (!input.title?.trim()) {
      throw new ValidationError({ title: 'Dê um nome ao áudio enviado.' });
    }
    if (existing.some((item) => item.assetId === asset.id)) {
      throw new ConflictError('duplicate_track', 'Este áudio já está no álbum.');
    }

    const variants = await this.store.listVariants(asset.id);
    const preferred =
      variants.find((variant) => variant.label === 'aac') ??
      variants.find((variant) => variant.format === 'm4a') ??
      variants[0];

    return {
      storageKey: preferred?.storageKey ?? asset.storageKey,
      durationMs: asset.durationMs ?? 0,
      title: input.title.trim(),
      artist: input.artist?.trim() || UPLOAD_ARTIST,
      license: UPLOAD_LICENSE,
      licenseUrl: null,
    };
  }

  private normalizeClip(
    input: { startMs?: number; endMs?: number },
    durationMs: number,
  ): { startMs: number; endMs: number } {
    if (durationMs <= 0) {
      throw new ValidationError({ audio: 'Áudio sem duração conhecida.' });
    }

    const startMs = Math.max(0, Math.floor(input.startMs ?? 0));
    if (startMs >= durationMs) {
      throw new ValidationError({ startMs: 'O início passa do fim da faixa.' });
    }

    const maxEnd = Math.min(durationMs, startMs + this.limits.maxClipMs);
    const endMs = Math.floor(input.endMs ?? maxEnd);

    if (endMs <= startMs) {
      throw new ValidationError({ endMs: 'O fim precisa ser depois do início.' });
    }
    if (endMs > durationMs) {
      throw new ValidationError({ endMs: 'O fim passa da duração da faixa.' });
    }
    if (endMs - startMs > this.limits.maxClipMs) {
      throw new ValidationError({
        endMs: `O trecho pode ter no máximo ${Math.round(this.limits.maxClipMs / 1000)} s.`,
      });
    }

    return { startMs, endMs };
  }

  private async makeClip(
    albumId: string,
    albumTrackId: string,
    storageKey: string,
    clip: { startMs: number; endMs: number },
  ): Promise<string> {
    let original: Buffer;
    try {
      original = await this.storage.get(storageKey);
    } catch {
      throw new ValidationError({ audio: 'Áudio indisponível no storage.' });
    }

    const result = await this.clip(original, clip.startMs, clip.endMs);
    const extension = result.format === 'ogg' ? 'ogg' : 'm4a';
    const contentType = extension === 'ogg' ? 'audio/ogg' : 'audio/mp4';
    const key = `albums/${albumId}/music/${albumTrackId}.${extension}`;
    await this.storage.put(key, result.data, contentType);
    return key;
  }

  private async sourceFor(record: AlbumTrackRecord): Promise<TrackSource | null> {
    if (record.trackId) {
      const track = await this.store.findMusicTrack(record.trackId);
      if (!track) return null;
      return {
        storageKey: track.audioKey,
        durationMs: track.durationMs,
        title: track.title,
        artist: track.artist,
        license: track.license,
        licenseUrl: track.licenseUrl,
      };
    }

    if (record.assetId) {
      const asset = await this.store.findAsset(record.assetId);
      if (!asset || asset.kind !== 'AUDIO' || asset.status !== 'READY') return null;

      const variants = await this.store.listVariants(asset.id);
      const preferred =
        variants.find((variant) => variant.label === 'aac') ??
        variants.find((variant) => variant.format === 'm4a') ??
        variants[0];

      return {
        storageKey: preferred?.storageKey ?? asset.storageKey,
        durationMs: asset.durationMs ?? 0,
        title: record.title ?? asset.originalName ?? 'Áudio enviado',
        artist: record.artist ?? UPLOAD_ARTIST,
        license: record.license ?? UPLOAD_LICENSE,
        licenseUrl: record.licenseUrl,
      };
    }

    return null;
  }

  private async view(record: AlbumTrackRecord): Promise<AlbumTrackView> {
    const source = await this.sourceFor(record);
    const durationMs = source?.durationMs ?? null;
    const endMs = record.endMs ?? durationMs ?? record.startMs;
    const available = Boolean(record.clipKey && source);
    const url =
      available && record.clipKey ? await this.storage.presignGet(record.clipKey, this.ttl) : null;

    return {
      id: record.id,
      order: record.order,
      source: record.trackId ? 'catalog' : 'upload',
      trackId: record.trackId,
      assetId: record.assetId,
      title: source?.title ?? record.title ?? 'Faixa indisponível',
      artist: source?.artist ?? record.artist,
      license: source?.license ?? record.license ?? 'Licença não informada',
      licenseUrl: source?.licenseUrl ?? record.licenseUrl,
      durationMs,
      startMs: record.startMs,
      endMs,
      clipMs: Math.max(0, endMs - record.startMs),
      gainDb: record.gainDb,
      fadeInMs: record.fadeInMs,
      fadeOutMs: record.fadeOutMs,
      url,
      available,
    };
  }

  async update(
    albumId: string,
    albumTrackId: string,
    token: string | null,
    input: AlbumTrackUpdateInput,
  ): Promise<AlbumTrackView> {
    const album = await this.auth(albumId, token);
    const record = await this.store.findAlbumTrack(album.id, albumTrackId);
    if (!record) throw new NotFoundError();

    const patch: Parameters<Store['updateAlbumTrack']>[2] = {};
    if (input.gainDb !== undefined) patch.gainDb = input.gainDb;
    if (input.fadeInMs !== undefined) patch.fadeInMs = input.fadeInMs;
    if (input.fadeOutMs !== undefined) patch.fadeOutMs = input.fadeOutMs;

    const clipChanged = input.startMs !== undefined || input.endMs !== undefined;
    if (clipChanged) {
      const source = await this.sourceFor(record);
      if (!source) {
        throw new ValidationError({ audio: 'A fonte desta faixa não está mais disponível.' });
      }

      const clip = this.normalizeClip(
        {
          startMs: input.startMs ?? record.startMs,
          endMs: input.endMs ?? record.endMs ?? undefined,
        },
        source.durationMs,
      );

      const previousClip = record.clipKey;
      const clipKey = await this.makeClip(album.id, record.id, source.storageKey, clip);
      patch.startMs = clip.startMs;
      patch.endMs = clip.endMs;
      patch.clipKey = clipKey;

      if (previousClip && previousClip !== clipKey) {
        await this.storage.delete(previousClip).catch(() => undefined);
      }
    }

    const updated = await this.store.updateAlbumTrack(album.id, record.id, patch);
    if (!updated) throw new NotFoundError();

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'music.update',
      entityType: 'AlbumTrack',
      entityId: record.id,
      metadata: { clipChanged },
    });

    return this.view(updated);
  }

  async remove(albumId: string, albumTrackId: string, token: string | null): Promise<void> {
    const album = await this.auth(albumId, token);
    const record = await this.store.findAlbumTrack(album.id, albumTrackId);
    if (!record) throw new NotFoundError();

    if (record.clipKey) {
      await this.storage.delete(record.clipKey).catch(() => undefined);
    }

    await this.store.deleteAlbumTrack(album.id, record.id);
    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'music.remove',
      entityType: 'AlbumTrack',
      entityId: record.id,
      metadata: { title: record.title },
    });
  }

  async reorder(
    albumId: string,
    token: string | null,
    input: MusicReorderInput,
  ): Promise<AlbumTrackView[]> {
    const album = await this.auth(albumId, token);
    const tracks = await this.store.listAlbumTracks(album.id);

    if (
      input.ids.length !== tracks.length ||
      new Set(input.ids).size !== tracks.length ||
      tracks.some((track) => !input.ids.includes(track.id))
    ) {
      throw new ValidationError({ ids: 'Envie todos os ids das faixas do álbum.' });
    }

    await this.store.reorderAlbumTracks(album.id, input.ids);
    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'music.reorder',
      entityType: 'Album',
      entityId: album.id,
      metadata: { ids: input.ids },
    });

    return this.list(album.id, token);
  }
}
