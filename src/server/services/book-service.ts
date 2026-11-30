import { authenticateEdit } from '../auth';
import {
  composeAlbum,
  type ComposeAlbumInput,
  type ComposeAudio,
  type ComposeQuote,
  type ComposeRetrospective,
  type ComposeSection,
  type ComposeWarning,
  type SpreadRole,
} from '../compose';
import type {
  AlbumRecord,
  AssetRecord,
  AssetVariantRecord,
  JsonObject,
  LetterKind,
  LetterRecord,
  SpreadRecord,
} from '../domain';
import { ConflictError, ValidationError } from '../errors';
import type { SpreadPhoto } from '../layouts';
import { chooseVariant } from '../media/variants';
import type { StorageAdapter } from '../media/storage';
import {
  buildRetrospective,
  selectTimelineEntries,
  type RetrospectiveView,
} from '../retrospective';
import type { BookComposeInput } from '../schemas';
import type { Store } from '../store';

export { chooseVariant };

export type BookMode = 'stored' | 'composed';
export type BookWarning = ComposeWarning | 'missing_media';

export interface BookPhoto {
  id: string;
  url: string | null;
  alt: string;
  width: number | null;
  height: number | null;
  blurhash: string | null;
}

export interface BookLetter {
  id?: string;
  kind: LetterKind;
  title: string | null;
  body: string;
  aiAssisted?: boolean;
}

export interface BookAudio {
  albumTrackId: string;
  title: string;
  subtitle: string | null;
  license: string;
  licenseUrl: string | null;
  startMs: number;
  endMs: number;
  clipMs: number;
  url: string | null;
  available: boolean;
}

export interface BookSpread {
  id: string;
  index: number;
  layoutId: string;
  role: SpreadRole;
  photos: BookPhoto[];
  title?: string;
  text?: string;
  letter?: BookLetter;
  quote?: ComposeQuote;
  date?: string;
  caption?: string;
  audio?: BookAudio;
  /** Spread gerado pela retrospectiva. */
  retrospective?: boolean;
  /** Carta persistida reutilizada por este spread, quando houver. */
  sourceLetterId?: string;
}

export interface BookStats {
  spreads: number;
  photos: number;
  letters: number;
  tracks: number;
  retrospective: number;
  textCharacters: number;
  missingMedia: number;
}

export interface BookView {
  albumId: string;
  title: string | null;
  themeKey: string;
  mode: BookMode;
  seed: string;
  spreads: BookSpread[];
  warnings: BookWarning[];
  stats: BookStats;
  /** Presente quando a prévia foi pedida com retrospectiva. */
  retrospective?: RetrospectiveView;
}

export interface BookCreated {
  spreads: number;
  letters: number;
  tracks: number;
  retrospective: number;
  replaced: number;
}

export interface BookApplyResult {
  book: BookView;
  created: BookCreated;
}

export interface BookServiceDeps {
  store: Store;
  secret: string;
  storage: StorageAdapter;
  presignTtlSeconds: number;
}

export interface BookPreviewOptions {
  seed?: string;
  retrospective?: boolean;
}

interface MediaIndex {
  assets: Map<string, AssetRecord>;
  variants: Map<string, AssetVariantRecord[]>;
}

const SPREAD_ROLES = new Set<SpreadRole>(['opening', 'chapter', 'body', 'closing']);

const LETTER_KINDS = new Set<LetterKind>([
  'DEDICATION',
  'EPIGRAPH',
  'VOW',
  'CONTRACT',
  'OPEN_WHEN',
  'QUOTE',
  'LETTER',
  'PLAYLIST_NOTE',
  'COLOPHON',
  'CUSTOM',
]);

function asString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

function asQuote(value: unknown): ComposeQuote | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const text = asString((value as { text?: unknown }).text);
  if (!text) return undefined;
  const attribution = asString((value as { attribution?: unknown }).attribution);
  return attribution ? { text, attribution } : { text };
}

interface StoredAudio {
  albumTrackId: string;
  title: string;
  subtitle: string | null;
  license: string;
  licenseUrl: string | null;
  startMs: number;
  endMs: number;
}

function asAudio(value: unknown): StoredAudio | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  const albumTrackId = asString(raw.albumTrackId);
  const title = asString(raw.title);
  if (!albumTrackId || !title) return undefined;

  const startMs = typeof raw.startMs === 'number' && raw.startMs >= 0 ? raw.startMs : 0;
  const endMs = typeof raw.endMs === 'number' && raw.endMs > startMs ? raw.endMs : startMs;

  return {
    albumTrackId,
    title,
    subtitle: asString(raw.subtitle) ?? null,
    license: asString(raw.license) ?? '',
    licenseUrl: asString(raw.licenseUrl) ?? null,
    startMs,
    endMs,
  };
}

function readLetterKind(value: unknown, fallback: LetterKind): LetterKind {
  return typeof value === 'string' && LETTER_KINDS.has(value as LetterKind)
    ? (value as LetterKind)
    : fallback;
}

function photoIdsFrom(data: JsonObject): string[] {
  const ids = asStringArray(data.photoIds);
  return ids.length > 0 ? ids : asStringArray(data.photos);
}

function roleFor(position: number, total: number, value: unknown): SpreadRole {
  if (position === 0) return 'opening';
  if (position === total - 1) return 'closing';
  return typeof value === 'string' && SPREAD_ROLES.has(value as SpreadRole)
    ? (value as SpreadRole)
    : 'body';
}

function statsFor(spreads: BookSpread[], missingMedia: number): BookStats {
  return {
    spreads: spreads.length,
    photos: spreads.reduce((total, spread) => total + spread.photos.length, 0),
    letters: spreads.filter((spread) => Boolean(spread.letter)).length,
    tracks: spreads.filter((spread) => Boolean(spread.audio)).length,
    retrospective: spreads.filter((spread) => Boolean(spread.retrospective)).length,
    textCharacters: spreads.reduce(
      (total, spread) =>
        total +
        (spread.title?.length ?? 0) +
        (spread.text?.length ?? 0) +
        (spread.letter?.body.length ?? 0) +
        (spread.quote?.text.length ?? 0),
      0,
    ),
    missingMedia,
  };
}

function buildComposeInput(
  album: AlbumRecord,
  assets: AssetRecord[],
  letters: LetterRecord[],
  music: BookAudio[],
  retrospective?: ComposeRetrospective,
): ComposeAlbumInput {
  const photos: SpreadPhoto[] = assets.map((asset, index) => ({
    id: asset.id,
    alt: asset.originalName?.trim() || `Foto ${index + 1}`,
    width: asset.width ?? undefined,
    height: asset.height ?? undefined,
    blurhash: asset.blurhash ?? undefined,
  }));

  const sections: ComposeSection[] = [];
  if (photos.length > 0) {
    sections.push({ id: 'memorias', photos });
  }

  const hasOtherContent =
    photos.length > 0 || letters.some((letter) => letter.kind !== 'COLOPHON') || music.length > 0;
  let closing: ComposeAlbumInput['closing'];

  for (const letter of letters) {
    const date = String(letter.createdAt.getFullYear());

    if (letter.kind === 'COLOPHON' && hasOtherContent) {
      closing = {
        title: letter.title ?? 'Colofão',
        body: letter.body,
        sourceLetterId: letter.id,
      };
      continue;
    }

    if (letter.kind === 'QUOTE' || letter.kind === 'EPIGRAPH') {
      sections.push({
        id: letter.id,
        title: letter.title ?? undefined,
        date,
        quote: { text: letter.body },
        sourceLetterId: letter.id,
      });
      continue;
    }

    sections.push({
      id: letter.id,
      title: letter.title ?? undefined,
      date,
      letter: letter.body,
      sourceLetterId: letter.id,
    });
  }

  const tracks: ComposeAudio[] = music
    .filter((track) => Boolean(track.url))
    .map((track) => ({
      albumTrackId: track.albumTrackId,
      title: track.title,
      subtitle: track.subtitle ?? undefined,
      url: track.url as string,
      license: track.license || undefined,
      licenseUrl: track.licenseUrl ?? undefined,
      startMs: track.startMs,
      endMs: track.endMs,
      durationMs: undefined,
    }));

  return {
    title: album.title ?? undefined,
    sections,
    ...(closing ? { closing } : {}),
    ...(tracks.length > 0 ? { music: tracks } : {}),
    ...(retrospective && retrospective.entries.length > 0 ? { retrospective } : {}),
  };
}

/**
 * Orquestra o livro sobre a persistência: lê spreads existentes ou compõe a
 * partir de fotos READY + cartas, assina as variantes e aplica a composição.
 */
export class BookService {
  private readonly store: Store;
  private readonly secret: string;
  private readonly storage: StorageAdapter;
  private readonly ttl: number;

  constructor(deps: BookServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
    this.storage = deps.storage;
    this.ttl = deps.presignTtlSeconds;
  }

  private auth(albumId: string, token: string | null): Promise<AlbumRecord> {
    return authenticateEdit(this.store, albumId, token, this.secret);
  }

  private async mediaIndex(albumId: string): Promise<MediaIndex> {
    const records = await this.store.listAssets(albumId);
    const ready = records
      .filter((asset) => asset.kind === 'IMAGE' && asset.status === 'READY')
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    const assets = new Map<string, AssetRecord>();
    for (const asset of ready) assets.set(asset.id, asset);

    const variants = new Map<string, AssetVariantRecord[]>();
    await Promise.all(
      ready.map(async (asset) => {
        variants.set(asset.id, await this.store.listVariants(asset.id));
      }),
    );

    return { assets, variants };
  }

  /** Faixas escolhidas, já com o clipe assinado. */
  private async musicFor(albumId: string): Promise<BookAudio[]> {
    const records = await this.store.listAlbumTracks(albumId);
    return Promise.all(
      records.map(async (record) => {
        const url = record.clipKey ? await this.storage.presignGet(record.clipKey, this.ttl) : null;
        const startMs = record.startMs;
        const endMs = record.endMs ?? startMs;

        return {
          albumTrackId: record.id,
          title: record.title ?? 'Faixa',
          subtitle: record.artist,
          license: record.license ?? '',
          licenseUrl: record.licenseUrl,
          startMs,
          endMs,
          clipMs: Math.max(0, endMs - startMs),
          url,
          available: Boolean(url),
        };
      }),
    );
  }

  private async resolvePhoto(
    asset: AssetRecord,
    position: number,
    index: MediaIndex,
  ): Promise<{ photo: BookPhoto; missing: boolean }> {
    const variant = chooseVariant(index.variants.get(asset.id) ?? []);
    const url = variant ? await this.storage.presignGet(variant.storageKey, this.ttl) : null;

    return {
      photo: {
        id: asset.id,
        url,
        alt: asset.originalName?.trim() || `Foto ${position + 1}`,
        width: asset.width,
        height: asset.height,
        blurhash: asset.blurhash,
      },
      missing: !url,
    };
  }

  private async composedView(
    album: AlbumRecord,
    seed: string,
    maxSpreads: number | undefined,
    index: MediaIndex,
    withRetrospective = false,
  ): Promise<BookView> {
    const [letters, music, tracks, people] = await Promise.all([
      this.store.listLetters(album.id),
      this.musicFor(album.id),
      withRetrospective ? this.store.listAlbumTracks(album.id) : Promise.resolve([]),
      withRetrospective ? this.store.listPeople(album.id) : Promise.resolve([]),
    ]);
    const letterById = new Map(letters.map((letter) => [letter.id, letter]));

    let retrospective: RetrospectiveView | undefined;
    let composeRetrospective: ComposeRetrospective | undefined;

    if (withRetrospective) {
      retrospective = buildRetrospective({
        album,
        photos: [...index.assets.values()],
        letters,
        tracks,
        people,
      });

      const entries = selectTimelineEntries(retrospective.entries, 6)
        .filter((entry) => Boolean(entry.photoId))
        .map((entry) => ({
          id: entry.id,
          date: entry.periodLabel,
          title: entry.title,
          text: entry.description ?? undefined,
          photoId: entry.photoId as string,
          photoIds: entry.photoIds,
        }));

      if (entries.length > 0) {
        composeRetrospective = {
          title: 'Retrospectiva',
          summary: retrospective.summary,
          entries,
        };
      }
    }

    const input = buildComposeInput(
      album,
      [...index.assets.values()],
      letters,
      music,
      composeRetrospective,
    );
    const composed = composeAlbum(input, { seed, maxSpreads });
    const warnings: BookWarning[] = [...composed.warnings];
    let missing = music.filter((track) => !track.available).length;

    const spreads: BookSpread[] = [];
    for (const spread of composed.spreads) {
      const photos: BookPhoto[] = [];

      for (const [position, photo] of spread.photos.entries()) {
        const asset = index.assets.get(photo.id);
        if (!asset) {
          missing += 1;
          continue;
        }

        const resolved = await this.resolvePhoto(asset, position, index);
        if (resolved.missing) missing += 1;
        photos.push(resolved.photo);
      }

      const quoteBody = spread.quote
        ? `“${spread.quote.text}”${spread.quote.attribution ? `\n\n— ${spread.quote.attribution}` : ''}`
        : undefined;
      const letterBody = spread.letter ?? quoteBody;

      spreads.push({
        id: spread.id,
        index: spread.index,
        layoutId: spread.layoutId,
        role: spread.role,
        photos,
        title: spread.title,
        text: spread.text,
        date: spread.date,
        caption: spread.caption,
        quote: spread.quote,
        sourceLetterId: spread.sourceLetterId,
        retrospective: spread.retrospective,
        audio: spread.audio
          ? {
              albumTrackId: spread.audio.albumTrackId,
              title: spread.audio.title,
              subtitle: spread.audio.subtitle ?? null,
              license: spread.audio.license ?? '',
              licenseUrl: spread.audio.licenseUrl ?? null,
              startMs: spread.audio.startMs,
              endMs: spread.audio.endMs,
              clipMs: Math.max(0, spread.audio.endMs - spread.audio.startMs),
              url: spread.audio.url,
              available: true,
            }
          : undefined,
        letter: letterBody
          ? {
              kind: spread.letterKind ?? (spread.quote ? 'QUOTE' : 'LETTER'),
              title: spread.quote?.attribution ?? null,
              body: letterBody,
              aiAssisted: spread.sourceLetterId
                ? (letterById.get(spread.sourceLetterId)?.aiAssisted ?? false)
                : false,
            }
          : undefined,
      });
    }

    if (missing > 0) warnings.push('missing_media');

    return {
      albumId: album.id,
      title: album.title,
      themeKey: album.themeKey,
      mode: 'composed',
      seed: composed.seed,
      spreads,
      warnings,
      stats: statsFor(spreads, missing),
      ...(retrospective ? { retrospective } : {}),
    };
  }

  private async storedView(album: AlbumRecord, index: MediaIndex): Promise<BookView> {
    const [spreads, letters, music] = await Promise.all([
      this.store.listSpreads(album.id),
      this.store.listLetters(album.id),
      this.musicFor(album.id),
    ]);

    const letterBySpread = new Map<string, LetterRecord>();
    for (const letter of letters) {
      if (letter.spreadId) letterBySpread.set(letter.spreadId, letter);
    }

    const musicById = new Map(music.map((track) => [track.albumTrackId, track]));

    let missing = 0;
    const bookSpreads: BookSpread[] = [];

    for (const [position, spread] of spreads.entries()) {
      const data = spread.data;
      const photos: BookPhoto[] = [];

      for (const [photoPosition, id] of photoIdsFrom(data).entries()) {
        const asset = index.assets.get(id);
        if (!asset) {
          missing += 1;
          continue;
        }

        const resolved = await this.resolvePhoto(asset, photoPosition, index);
        if (resolved.missing) missing += 1;
        photos.push(resolved.photo);
      }

      const record = letterBySpread.get(spread.id);
      const body = record?.body ?? asString(data.letter);
      const letter: BookLetter | undefined = body
        ? {
            id: record?.id,
            kind: record?.kind ?? readLetterKind(data.letterKind, 'LETTER'),
            title: record?.title ?? asString(data.letterTitle) ?? null,
            body,
            aiAssisted: record?.aiAssisted ?? false,
          }
        : undefined;

      const snapshot = asAudio(data.audio);
      let audio: BookAudio | undefined;
      if (snapshot) {
        const current = musicById.get(snapshot.albumTrackId);
        const url = current?.url ?? null;
        if (!url) missing += 1;

        const startMs = current?.startMs ?? snapshot.startMs;
        const endMs = current?.endMs ?? snapshot.endMs;
        audio = {
          albumTrackId: snapshot.albumTrackId,
          title: current?.title ?? snapshot.title,
          subtitle: current?.subtitle ?? snapshot.subtitle,
          license: current?.license ?? snapshot.license,
          licenseUrl: current?.licenseUrl ?? snapshot.licenseUrl,
          startMs,
          endMs,
          clipMs: Math.max(0, endMs - startMs),
          url,
          available: Boolean(url),
        };
      }

      bookSpreads.push({
        id: spread.id,
        index: position,
        layoutId: spread.layoutId,
        role: roleFor(position, spreads.length, data.role),
        photos,
        title: asString(data.title),
        text: asString(data.text),
        date: asString(data.date),
        caption: asString(data.caption),
        quote: asQuote(data.quote),
        letter,
        audio,
        retrospective: data.retrospective === true,
        sourceLetterId: record?.id,
      });
    }

    const warnings: BookWarning[] = [];
    if (missing > 0) warnings.push('missing_media');

    return {
      albumId: album.id,
      title: album.title,
      themeKey: album.themeKey,
      mode: 'stored',
      seed: asString(spreads[0]?.data.seed) ?? 'stored',
      spreads: bookSpreads,
      warnings,
      stats: statsFor(bookSpreads, missing),
    };
  }

  /**
   * View pública do livro: usa os spreads salvos e assina a mídia sem exigir
   * editToken. A resolução do token público fica a cargo do chamador.
   */
  async publicView(album: AlbumRecord, options: BookPreviewOptions = {}): Promise<BookView> {
    const index = await this.mediaIndex(album.id);
    const stored = await this.store.listSpreads(album.id);

    if (stored.length > 0) return this.storedView(album, index);

    return this.composedView(
      album,
      options.seed ?? `album:${album.id}`,
      undefined,
      index,
      options.retrospective ?? false,
    );
  }

  /**
   * Pré-visualiza o livro. Com spreads persistidos, mostra o que está salvo;
   * sem spreads, compõe em memória a partir de fotos READY e cartas.
   */
  async preview(
    albumId: string,
    token: string | null,
    options: BookPreviewOptions = {},
  ): Promise<BookView> {
    const album = await this.auth(albumId, token);
    const index = await this.mediaIndex(album.id);
    const stored = await this.store.listSpreads(album.id);

    if (stored.length > 0) return this.storedView(album, index);

    return this.composedView(
      album,
      options.seed ?? `album:${album.id}`,
      undefined,
      index,
      options.retrospective ?? false,
    );
  }

  /**
   * Aplica a composição. Sem `replace`, recusa sobrescrever um livro existente;
   * com `replace`, apaga spreads e cartas anexadas antes de recriar.
   */
  async apply(
    albumId: string,
    token: string | null,
    input: BookComposeInput,
  ): Promise<BookApplyResult> {
    const album = await this.auth(albumId, token);
    const existing = await this.store.listSpreads(album.id);

    if (existing.length > 0 && !input.replace) {
      throw new ConflictError(
        'already_composed',
        'Este álbum já tem spreads. Use replace=true para recompor.',
      );
    }

    const index = await this.mediaIndex(album.id);
    const seed = input.seed ?? `album:${album.id}`;
    const view = await this.composedView(
      album,
      seed,
      input.maxSpreads,
      index,
      input.retrospective ?? false,
    );

    if (view.spreads.length === 0) {
      throw new ValidationError({
        album: 'Não há fotos, cartas ou músicas para compor o livro.',
      });
    }

    let replaced = 0;
    if (existing.length > 0) {
      const existingIds = new Set(existing.map((spread) => spread.id));
      const letters = await this.store.listLetters(album.id);

      for (const letter of letters) {
        if (letter.spreadId && existingIds.has(letter.spreadId)) {
          await this.store.deleteLetter(album.id, letter.id);
        }
      }

      for (const spread of existing) {
        await this.store.deleteSpread(album.id, spread.id);
      }
      replaced = existing.length;
    }

    let attachedLetters = 0;
    const createdSpreads: BookSpread[] = [];

    for (const [position, spread] of view.spreads.entries()) {
      const data: JsonObject = {
        photoIds: spread.photos.map((photo) => photo.id),
        role: spread.role,
        seed,
      };

      if (spread.title) data.title = spread.title;
      if (spread.text) data.text = spread.text;
      if (spread.date) data.date = spread.date;
      if (spread.caption) data.caption = spread.caption;
      if (spread.quote) data.quote = spread.quote;
      if (spread.retrospective) data.retrospective = true;
      if (spread.audio) {
        data.audio = {
          albumTrackId: spread.audio.albumTrackId,
          title: spread.audio.title,
          subtitle: spread.audio.subtitle,
          license: spread.audio.license,
          licenseUrl: spread.audio.licenseUrl,
          startMs: spread.audio.startMs,
          endMs: spread.audio.endMs,
        };
      }
      if (spread.letter) {
        data.letterKind = spread.letter.kind;
        if (spread.letter.title) data.letterTitle = spread.letter.title;
      }

      const record: SpreadRecord = await this.store.createSpread({
        albumId: album.id,
        layoutId: spread.layoutId,
        order: position,
        data,
      });

      let letterId: string | undefined;
      let linkedLetter: LetterRecord | null = null;
      if (spread.letter) {
        // Carta que já existe é vinculada ao spread em vez de duplicada.
        if (spread.sourceLetterId) {
          linkedLetter = await this.store.updateLetter(album.id, spread.sourceLetterId, {
            spreadId: record.id,
            order: attachedLetters,
          });
          if (linkedLetter) letterId = linkedLetter.id;
        }

        if (!letterId) {
          const letter = await this.store.createLetter({
            albumId: album.id,
            spreadId: record.id,
            kind: spread.letter.kind,
            title: spread.letter.title,
            body: spread.letter.body,
            order: attachedLetters,
          });
          letterId = letter.id;
        }

        attachedLetters += 1;
        data.letterId = letterId;
        await this.store.updateSpread(album.id, record.id, { data });
      }

      createdSpreads.push({
        ...spread,
        id: record.id,
        index: position,
        letter: spread.letter
          ? {
              ...spread.letter,
              id: letterId,
              ...(linkedLetter
                ? {
                    kind: linkedLetter.kind,
                    title: linkedLetter.title,
                    body: linkedLetter.body,
                  }
                : {}),
            }
          : undefined,
      });
    }

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'book.compose',
      entityType: 'Album',
      entityId: album.id,
      metadata: {
        seed,
        spreads: createdSpreads.length,
        letters: attachedLetters,
        tracks: createdSpreads.filter((spread) => Boolean(spread.audio)).length,
        retrospective: createdSpreads.filter((spread) => Boolean(spread.retrospective)).length,
        replaced,
      },
    });

    return {
      book: {
        ...view,
        mode: 'stored',
        spreads: createdSpreads,
      },
      created: {
        spreads: createdSpreads.length,
        letters: attachedLetters,
        tracks: createdSpreads.filter((spread) => Boolean(spread.audio)).length,
        retrospective: createdSpreads.filter((spread) => Boolean(spread.retrospective)).length,
        replaced,
      },
    };
  }
}
