import {
  SPREAD_LAYOUTS,
  countPhotoSlots,
  layoutFits,
  resolveLayout,
  type SlotKind,
  type SpreadLayout,
  type SpreadPhoto,
} from './layouts';

export type SpreadRole = 'opening' | 'chapter' | 'body' | 'closing';

export interface ComposeQuote {
  text: string;
  attribution?: string;
}

export interface ComposeSection {
  id?: string;
  title?: string;
  date?: string;
  photos?: SpreadPhoto[];
  text?: string;
  letter?: string;
  quote?: ComposeQuote;
  /** Carta de origem, quando o texto veio de uma entidade persistida. */
  sourceLetterId?: string;
}

export interface ComposeAudio {
  albumTrackId: string;
  title: string;
  subtitle?: string;
  url: string;
  license?: string;
  licenseUrl?: string;
  startMs: number;
  endMs: number;
  durationMs?: number;
}

export interface ComposeTimelineEntry {
  id: string;
  /** Rótulo curto de data, exibido no slot de data do `l22`. */
  date: string;
  title?: string;
  text?: string;
  photoId: string;
  /** Alternativas do mesmo grupo, caso a foto principal já tenha sido usada. */
  photoIds?: string[];
}

export interface ComposeRetrospective {
  title?: string;
  summary?: string;
  entries: ComposeTimelineEntry[];
}

export interface ComposeAlbumInput {
  title?: string;
  sections: ComposeSection[];
  closing?: { title?: string; body?: string; sourceLetterId?: string };
  /** Trilha escolhida; cada faixa vira um spread `l23`/`l24`. */
  music?: ComposeAudio[];
  /** Retrospectiva opcional, inserida antes do fechamento. */
  retrospective?: ComposeRetrospective;
}

export interface ComposedSpread {
  id: string;
  index: number;
  layoutId: string;
  role: SpreadRole;
  sectionId?: string;
  photos: SpreadPhoto[];
  title?: string;
  text?: string;
  letter?: string;
  /** Natureza do texto de carta, para persistir a entidade correta. */
  letterKind?: 'LETTER' | 'QUOTE' | 'COLOPHON';
  /** Carta persistida que originou este spread, para reutilizar em vez de duplicar. */
  sourceLetterId?: string;
  quote?: ComposeQuote;
  date?: string;
  caption?: string;
  audio?: ComposeAudio;
  /** Marca spreads gerados pela retrospectiva (capítulo, resumo e linha do tempo). */
  retrospective?: boolean;
}

export type ComposeWarning = 'empty_album' | 'truncated' | 'adjacent_repeat' | 'closing_truncated';

export interface ComposeStats {
  photos: number;
  textCharacters: number;
  spreads: number;
  tracks: number;
  retrospective: number;
  families: string[];
  truncated: boolean;
}

export interface ComposedAlbum {
  seed: string;
  spreads: ComposedSpread[];
  warnings: ComposeWarning[];
  stats: ComposeStats;
}

export interface ComposeOptions {
  seed?: string;
  maxSpreads?: number;
}

const DEFAULT_MAX_SPREADS = 80;
const MAX_BODY_TEXT = 900;
const MAX_CLOSING_TEXT = 1800;

/** FNV-1a 32 bits: estável entre processos e independente de Math.random. */
export function seedFromString(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** PRNG pequeno e determinístico; não é criptográfico. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export type PhotoOrientation = 'portrait' | 'landscape' | 'panorama' | 'square' | 'mixed';

export function photoOrientation(photos: SpreadPhoto[]): PhotoOrientation {
  if (photos.length === 0) return 'mixed';

  const classes = photos.map((photo) => {
    if (!photo.width || !photo.height) return 'mixed' as const;
    const ratio = photo.width / photo.height;
    if (ratio >= 1.8) return 'panorama' as const;
    if (ratio <= 0.72) return 'portrait' as const;
    if (ratio >= 0.92 && ratio <= 1.08) return 'square' as const;
    return 'landscape' as const;
  });

  const unique = new Set(classes);
  if (unique.size > 1) return 'mixed';
  return classes[0] ?? 'mixed';
}

/**
 * Corta texto no último espaço antes do limite, preservando palavras. Se não
 * houver espaço razoável, corta no limite duro.
 */
export function takeText(text: string, max: number): { piece: string; rest: string } {
  const normalized = text.trim();
  if (!normalized) return { piece: '', rest: '' };
  if (max <= 0) return { piece: '', rest: normalized };
  if (normalized.length <= max) return { piece: normalized, rest: '' };

  const window = normalized.slice(0, max);
  const breakAt = window.lastIndexOf(' ');
  const cut = breakAt >= Math.floor(max * 0.6) ? breakAt : max;

  return {
    piece: normalized.slice(0, cut).trim(),
    rest: normalized.slice(cut).trim(),
  };
}

function maxTextForPhotos(photoCount: number): number {
  const capacities = SPREAD_LAYOUTS.filter(
    (layout) =>
      layoutFits(layout, photoCount) &&
      layout.textCapacity > 0 &&
      layout.slots.some((slot) => slot.kind === 'text'),
  ).map((layout) => layout.textCapacity);

  return Math.min(MAX_BODY_TEXT, Math.max(0, ...capacities));
}

interface ChooseContext {
  photoCount: number;
  textLength: number;
  role: SpreadRole;
  orientation: PhotoOrientation;
  previousLayoutId?: string;
  previousFamily?: string;
  requiredKind?: SlotKind;
  rng: () => number;
}

function scoreLayout(layout: SpreadLayout, context: ChooseContext): number {
  let score = 100 - Math.abs(countPhotoSlots(layout) - context.photoCount) * 3;

  if (context.textLength > 0) {
    score += Math.min(layout.textCapacity - context.textLength, 240) / 20;
  }

  if (context.role === 'opening') {
    if (['l30', 'l01', 'l09', 'l26'].includes(layout.id)) score += 40;
    if (layout.family === 'chapter') score += 8;
  }

  if (context.role === 'chapter') {
    if (['l25', 'l26'].includes(layout.id)) score += 45;
    if (layout.family === 'chapter') score += 20;
  }

  if (context.orientation === 'panorama' && layout.family === 'panorama') score += 14;
  if (context.orientation === 'panorama' && layout.family === 'full') score += 8;
  if (context.orientation === 'portrait' && layout.family === 'portrait') score += 10;
  if (context.orientation === 'portrait' && layout.family === 'duo') score += 4;
  if (context.orientation === 'square' && ['grid', 'contact'].includes(layout.family)) {
    score += 8;
  }

  if (layout.id === context.previousLayoutId) score -= 1000;
  if (layout.family === context.previousFamily) score -= 8;

  return score + context.rng() * 6;
}

function candidatesFor(context: ChooseContext): SpreadLayout[] {
  return SPREAD_LAYOUTS.filter((layout) => {
    if (!layoutFits(layout, context.photoCount)) return false;
    if (context.photoCount === 0 && countPhotoSlots(layout) > 0) return false;
    if (context.photoCount > 0 && countPhotoSlots(layout) === 0) return false;
    if (context.textLength > 0 && layout.textCapacity < context.textLength) return false;
    if (context.requiredKind && !layout.slots.some((slot) => slot.kind === context.requiredKind)) {
      return false;
    }
    return true;
  });
}

export function chooseLayout(context: ChooseContext): SpreadLayout {
  const candidates = candidatesFor(context);
  if (candidates.length === 0) return resolveLayout(context.previousLayoutId);

  const withoutPrevious = candidates.filter((layout) => layout.id !== context.previousLayoutId);
  const pool = withoutPrevious.length > 0 ? withoutPrevious : candidates;

  return pool.reduce((best, layout) =>
    scoreLayout(layout, context) > scoreLayout(best, context) ? layout : best,
  );
}

function chunkPhotos(photos: SpreadPhoto[], rng: () => number): SpreadPhoto[][] {
  const remaining = [...photos];
  const chunks: SpreadPhoto[][] = [];

  while (remaining.length > 0) {
    let size: number;
    if (remaining.length === 9 && rng() < 0.4) size = 9;
    else if (remaining.length >= 7) size = 6;
    else if (remaining.length === 5) size = 5;
    else size = remaining.length;

    if (remaining.length - size === 1 && size > 1) size -= 1;
    if (size > 9) size = 9;
    if (size < 1) size = 1;

    chunks.push(remaining.splice(0, size));
  }

  return chunks;
}

function composeStats(spreads: ComposedSpread[], truncated: boolean): ComposeStats {
  return {
    photos: spreads.reduce((total, spread) => total + spread.photos.length, 0),
    textCharacters: spreads.reduce(
      (total, spread) =>
        total +
        (spread.text?.length ?? 0) +
        (spread.letter?.length ?? 0) +
        (spread.quote?.text.length ?? 0),
      0,
    ),
    spreads: spreads.length,
    tracks: spreads.filter((spread) => Boolean(spread.audio)).length,
    retrospective: spreads.filter((spread) => Boolean(spread.retrospective)).length,
    families: [...new Set(spreads.map((spread) => resolveLayout(spread.layoutId).family))],
    truncated,
  };
}

/**
 * Compõe o álbum inteiro. A abertura consome a primeira foto; cada seção com
 * título ganha uma página de capítulo; o corpo distribui fotos em blocos que
 * cabem nos layouts; o texto excedente vira spread de carta. O fechamento é
 * sempre um colofão.
 */
export function composeAlbum(
  input: ComposeAlbumInput,
  options: ComposeOptions = {},
): ComposedAlbum {
  const seed = options.seed ?? 'nosso-livro';
  const maxSpreads = Math.max(1, options.maxSpreads ?? DEFAULT_MAX_SPREADS);
  const rng = mulberry32(seedFromString(seed));
  const warnings: ComposeWarning[] = [];
  const spreads: ComposedSpread[] = [];
  let truncated = false;
  const music = (input.music ?? []).filter((track) => Boolean(track.url));
  const retrospectiveEntries = (input.retrospective?.entries ?? []).filter((entry) =>
    Boolean(entry.photoId),
  );
  const retrospectiveSummary = input.retrospective?.summary?.trim() ?? '';
  const retrospectiveTitle = input.retrospective?.title?.trim() || 'Retrospectiva';

  const sections = input.sections
    .map((section, index) => ({
      ...section,
      id: section.id ?? `s${index + 1}`,
      photos: [...(section.photos ?? [])],
      text: section.text?.trim() ?? '',
      letter: section.letter?.trim() ?? '',
    }))
    .filter(
      (section) =>
        section.photos.length > 0 ||
        section.text.length > 0 ||
        section.letter.length > 0 ||
        Boolean(section.quote) ||
        Boolean(section.title),
    );

  function push(spread: Omit<ComposedSpread, 'id' | 'index'>): boolean {
    if (spreads.length >= maxSpreads) {
      truncated = true;
      if (!warnings.includes('truncated')) warnings.push('truncated');
      return false;
    }

    spreads.push({
      ...spread,
      id: `s${String(spreads.length + 1).padStart(2, '0')}`,
      index: spreads.length,
    });
    return true;
  }

  function previous(): ComposedSpread | undefined {
    return spreads.at(-1);
  }

  function chooseFor(
    photoCount: number,
    textLength: number,
    role: SpreadRole,
    photos: SpreadPhoto[],
    requiredKind?: SlotKind,
  ): SpreadLayout {
    const last = previous();
    return chooseLayout({
      photoCount,
      textLength,
      role,
      orientation: photoOrientation(photos),
      previousLayoutId: last?.layoutId,
      previousFamily: last ? resolveLayout(last.layoutId).family : undefined,
      requiredKind,
      rng,
    });
  }

  function addTextSpreads(text: string, sectionId: string): void {
    let pending = text.trim();
    while (pending) {
      const { piece, rest } = takeText(pending, MAX_CLOSING_TEXT);
      if (!piece) break;
      push({
        layoutId: 'l13',
        role: 'body',
        sectionId,
        photos: [],
        letter: piece,
        letterKind: 'LETTER',
      });
      pending = rest;
    }
  }

  function takePhoto(): SpreadPhoto | undefined {
    for (const section of sections) {
      const photo = section.photos.shift();
      if (photo) return photo;
    }
    return undefined;
  }

  function reservePhoto(id: string): SpreadPhoto | undefined {
    for (const section of sections) {
      const index = section.photos.findIndex((photo) => photo.id === id);
      if (index >= 0) {
        const [photo] = section.photos.splice(index, 1);
        return photo;
      }
    }
    return undefined;
  }

  // A retrospectiva reserva suas fotos depois da abertura e da trilha: assim a
  // primeira foto continua abrindo o livro e a linha do tempo não duplica nem
  // rouba a imagem do miolo.
  if (sections.length === 0 && music.length === 0 && retrospectiveEntries.length === 0) {
    return {
      seed,
      spreads: [],
      warnings: ['empty_album'],
      stats: composeStats([], false),
    };
  }

  const openingPhoto = takePhoto();

  if (openingPhoto) {
    const title = input.title?.trim() ?? '';
    const layout = chooseFor(
      1,
      title.length,
      'opening',
      [openingPhoto],
      title ? 'text' : undefined,
    );
    push({
      layoutId: layout.id,
      role: 'opening',
      photos: [openingPhoto],
      title: title || undefined,
    });
  } else if (input.title?.trim()) {
    push({
      layoutId: 'l25',
      role: 'opening',
      photos: [],
      title: input.title.trim(),
    });
  }

  // A trilha entra logo depois da abertura. Alterna foto + faixa (`l23`) com
  // memória escrita + faixa (`l24`); sem foto disponível, usa `l24`.
  for (const [index, track] of music.entries()) {
    const photo = index % 2 === 0 ? takePhoto() : undefined;
    const title = takeText(track.title, 120).piece;

    if (photo) {
      push({
        layoutId: 'l23',
        role: 'body',
        photos: [photo],
        title,
        caption: track.subtitle,
        audio: track,
      });
    } else {
      push({
        layoutId: 'l24',
        role: 'body',
        photos: [],
        title,
        text: track.subtitle,
        audio: track,
      });
    }
  }

  const retrospectivePhotos = new Map<string, SpreadPhoto>();
  for (const entry of retrospectiveEntries) {
    const candidates = [entry.photoId, ...(entry.photoIds ?? [])];
    for (const id of candidates) {
      const photo = reservePhoto(id);
      if (photo) {
        retrospectivePhotos.set(entry.id, photo);
        break;
      }
    }
  }

  for (const section of sections) {
    const sectionPhotos = section.photos;

    if (section.title?.trim()) {
      const title = section.title.trim();
      const photo = sectionPhotos.shift();

      if (photo) {
        const layout = chooseFor(1, title.length, 'chapter', [photo], 'text');
        push({
          layoutId: layout.id,
          role: 'chapter',
          sectionId: section.id,
          photos: [photo],
          title,
          date: section.date,
          sourceLetterId: section.sourceLetterId,
        });
      } else {
        push({
          layoutId: 'l25',
          role: 'chapter',
          sectionId: section.id,
          photos: [],
          title,
          date: section.date,
          sourceLetterId: section.sourceLetterId,
        });
      }
    }

    if (section.quote) {
      let photos: SpreadPhoto[] = [];
      if (sectionPhotos.length >= 2) photos = sectionPhotos.splice(0, 2);
      else if (sectionPhotos.length === 1) photos = sectionPhotos.splice(0, 1);

      if (photos.length > 0) {
        const layout = chooseFor(photos.length, section.quote.text.length, 'body', photos, 'quote');
        push({
          layoutId: layout.id,
          role: 'body',
          sectionId: section.id,
          photos,
          quote: section.quote,
          date: section.date,
          sourceLetterId: section.sourceLetterId,
        });
      } else {
        push({
          layoutId: 'l13',
          role: 'body',
          sectionId: section.id,
          photos: [],
          letter: `“${section.quote.text}”${section.quote.attribution ? `\n\n— ${section.quote.attribution}` : ''}`,
          letterKind: 'QUOTE',
          date: section.date,
          sourceLetterId: section.sourceLetterId,
        });
      }
    }

    const chunks = chunkPhotos(sectionPhotos, rng);
    let pendingText = section.text;

    for (const chunk of chunks) {
      const capacity = maxTextForPhotos(chunk.length);
      const { piece, rest } = takeText(pendingText, capacity);
      pendingText = rest;

      const layout = chooseFor(
        chunk.length,
        piece.length,
        'body',
        chunk,
        piece ? 'text' : undefined,
      );
      push({
        layoutId: layout.id,
        role: 'body',
        sectionId: section.id,
        photos: chunk,
        text: piece || undefined,
        title: undefined,
        date: section.date,
      });
    }

    if (pendingText) addTextSpreads(pendingText, section.id);

    if (section.letter) {
      const { piece, rest } = takeText(section.letter, MAX_CLOSING_TEXT);
      push({
        layoutId: 'l13',
        role: 'body',
        sectionId: section.id,
        photos: [],
        letter: piece,
        letterKind: 'LETTER',
        sourceLetterId: section.sourceLetterId,
      });
      if (rest) addTextSpreads(rest, section.id);
    }
  }

  // A retrospectiva fecha o miolo: capítulo, resumo em página inteira e uma
  // linha do tempo com as fotos reservadas. O fechamento continua sendo `l34`.
  if (retrospectiveEntries.length > 0 || retrospectiveSummary) {
    push({
      layoutId: 'l25',
      role: 'chapter',
      photos: [],
      title: retrospectiveTitle,
      retrospective: true,
    });

    if (retrospectiveSummary) {
      const { piece } = takeText(retrospectiveSummary, MAX_CLOSING_TEXT);
      push({
        layoutId: 'l13',
        role: 'body',
        photos: [],
        text: piece,
        retrospective: true,
      });
    }

    for (const entry of retrospectiveEntries) {
      const photo = retrospectivePhotos.get(entry.id);
      if (!photo) continue;
      if (spreads.some((spread) => spread.photos.some((item) => item.id === photo.id))) continue;
      push({
        layoutId: 'l22',
        role: 'body',
        photos: [photo],
        date: entry.date,
        title: entry.title,
        text: entry.text,
        retrospective: true,
      });
    }
  }

  if (spreads.length > 0) {
    const closingBody =
      input.closing?.body?.trim() ??
      `Este livro reúne ${sections.length} ${sections.length === 1 ? 'capítulo' : 'capítulos'} e ${spreads.reduce((total, spread) => total + spread.photos.length, 0)} fotos.`;
    const { piece } = takeText(closingBody, MAX_CLOSING_TEXT);
    if (piece.length < closingBody.length && !warnings.includes('closing_truncated')) {
      warnings.push('closing_truncated');
    }

    push({
      layoutId: 'l34',
      role: 'closing',
      photos: [],
      title: input.closing?.title ?? 'Colofão',
      letter: piece,
      letterKind: 'COLOPHON',
      sourceLetterId: input.closing?.sourceLetterId,
    });
  }

  for (let index = 1; index < spreads.length; index += 1) {
    // A linha do tempo repete `l22` de propósito; não é um defeito de escolha.
    if (spreads[index]?.retrospective && spreads[index - 1]?.retrospective) continue;
    if (spreads[index]?.layoutId === spreads[index - 1]?.layoutId) {
      if (!warnings.includes('adjacent_repeat')) warnings.push('adjacent_repeat');
      break;
    }
  }

  return {
    seed,
    spreads,
    warnings,
    stats: composeStats(spreads, truncated),
  };
}
