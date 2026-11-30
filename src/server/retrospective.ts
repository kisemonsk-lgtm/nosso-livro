import type {
  AlbumRecord,
  AlbumTrackRecord,
  AssetRecord,
  LetterRecord,
  LetterKind,
  PersonRecord,
} from './domain';

export type RetrospectiveKind = 'album' | 'photo' | 'letter' | 'music' | 'publication';

export type RetrospectiveWarning = 'empty_album' | 'no_photos' | 'single_month' | 'missing_media';

export interface RetrospectiveEntry {
  id: string;
  kind: RetrospectiveKind;
  /** Data ISO do acontecimento. */
  date: string;
  /** Data longa em pt-BR, para leitura. */
  dateLabel: string;
  /** Mês/ano em pt-BR, usado no slot de data da linha do tempo. */
  periodLabel: string;
  title: string;
  description: string | null;
  photoId: string | null;
  /** Todas as fotos do grupo, para a composição escolher uma disponível. */
  photoIds: string[];
  photoAlt: string | null;
  /** URL assinada; preenchida pelo serviço, nunca pelo construtor puro. */
  photoUrl?: string | null;
}

export interface RetrospectiveHighlight {
  photoId: string;
  alt: string;
  date: string;
}

export interface RetrospectiveStats {
  photos: number;
  letters: number;
  tracks: number;
  people: number;
  words: number;
  months: number;
  firstAt: string | null;
  lastAt: string | null;
}

export interface RetrospectiveView {
  albumId: string;
  title: string | null;
  generatedAt: string;
  range: { from: string | null; to: string | null; label: string };
  stats: RetrospectiveStats;
  summary: string;
  entries: RetrospectiveEntry[];
  highlights: {
    firstPhoto: RetrospectiveHighlight | null;
    lastPhoto: RetrospectiveHighlight | null;
    longestLetter: { id: string; title: string | null; words: number } | null;
  };
  warnings: RetrospectiveWarning[];
}

export interface RetrospectiveInput {
  album: AlbumRecord;
  /** Imagens já filtradas para READY; a ordem é refeita por data. */
  photos: AssetRecord[];
  letters: LetterRecord[];
  tracks: AlbumTrackRecord[];
  people: PersonRecord[];
  now?: Date;
}

const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const FULL_DATE = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
});

const LETTER_LABEL: Record<LetterKind, string> = {
  DEDICATION: 'Dedicatória',
  EPIGRAPH: 'Epígrafe',
  VOW: 'Promessa',
  CONTRACT: 'Contrato',
  OPEN_WHEN: 'Abra quando',
  QUOTE: 'Citação',
  LETTER: 'Carta',
  PLAYLIST_NOTE: 'Nota de playlist',
  COLOPHON: 'Colofão',
  CUSTOM: 'Memória',
};

const KIND_ORDER: Record<RetrospectiveKind, number> = {
  album: 0,
  photo: 1,
  letter: 2,
  music: 3,
  publication: 4,
};

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(date: Date): string {
  return MONTH.format(date);
}

function fullDate(date: Date): string {
  return FULL_DATE.format(date);
}

function excerpt(value: string, limit = 160): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  const boundary = cut.lastIndexOf(' ');
  return `${(boundary > limit * 0.6 ? cut.slice(0, boundary) : cut).trimEnd()}…`;
}

function wordCount(value: string): number {
  return value.trim() ? value.trim().split(/\s+/).length : 0;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function joinPt(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`;
}

function buildSummary(input: {
  photos: number;
  letters: number;
  tracks: number;
  people: number;
  words: number;
  months: number;
  from: Date | null;
  to: Date | null;
}): string {
  const { photos, letters, tracks, people, words, months, from, to } = input;
  const total = photos + letters + tracks;

  if (total === 0) {
    return 'Ainda não há memórias suficientes para uma retrospectiva. Envie fotos, escreva uma carta ou escolha uma música.';
  }

  const parts: string[] = [];
  if (photos > 0) parts.push(plural(photos, 'foto', 'fotos'));
  if (letters > 0) parts.push(plural(letters, 'carta', 'cartas'));
  if (tracks > 0) parts.push(plural(tracks, 'música', 'músicas'));

  const range =
    from && to
      ? monthKey(from) === monthKey(to)
        ? `em ${monthLabel(from)}`
        : `de ${monthLabel(from)} a ${monthLabel(to)}`
      : '';

  let summary = `Este álbum reúne ${joinPt(parts)}${range ? `, ${range}` : ''}.`;

  if (people > 0 || words > 0) {
    const peoplePart = people > 0 ? plural(people, 'pessoa', 'pessoas') : '';
    const wordsPart = words > 0 ? plural(words, 'palavra guardada', 'palavras guardadas') : '';
    summary += ` São ${joinPt([peoplePart, wordsPart].filter(Boolean))}.`;
  }

  if (from && to) {
    summary +=
      monthKey(from) === monthKey(to)
        ? ` Tudo aconteceu em ${monthLabel(from)}.`
        : ` A primeira memória é de ${fullDate(from)}; a última, de ${fullDate(to)}.`;
  }

  if (months > 1) {
    summary += ` A linha do tempo cobre ${plural(months, 'mês', 'meses')}.`;
  }

  return summary;
}

/**
 * Constrói a retrospectiva a partir do que já existe. Nada é inventado: fotos
 * são agrupadas por mês de envio, cartas e músicas entram pela data de criação e
 * a publicação entra quando aconteceu. O resultado é determinístico.
 */
export function buildRetrospective(input: RetrospectiveInput): RetrospectiveView {
  const photos = input.photos
    .filter((photo) => photo.kind === 'IMAGE' && photo.status === 'READY')
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const letters = [...input.letters].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const tracks = [...input.tracks].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const people = [...input.people].sort((a, b) => a.order - b.order);

  const entries: RetrospectiveEntry[] = [];
  const contentDates: Date[] = [];

  entries.push({
    id: `album:${input.album.id}`,
    kind: 'album',
    date: input.album.createdAt.toISOString(),
    dateLabel: fullDate(input.album.createdAt),
    periodLabel: monthLabel(input.album.createdAt),
    title: 'O começo',
    description: 'O álbum foi criado.',
    photoId: null,
    photoIds: [],
    photoAlt: null,
  });

  const groups = new Map<string, AssetRecord[]>();
  for (const photo of photos) {
    const key = monthKey(photo.createdAt);
    const group = groups.get(key);
    if (group) group.push(photo);
    else groups.set(key, [photo]);
    contentDates.push(photo.createdAt);
  }

  for (const [key, group] of groups) {
    const first = group[0];
    if (!first) continue;
    const alt = first.originalName?.trim() || 'Foto';
    entries.push({
      id: `photos:${key}`,
      kind: 'photo',
      date: first.createdAt.toISOString(),
      dateLabel: fullDate(first.createdAt),
      periodLabel: monthLabel(first.createdAt),
      title: group.length === 1 ? 'Uma foto' : `${group.length} fotos`,
      description: group.length === 1 ? `“${alt}”` : `A primeira do mês é “${alt}”.`,
      photoId: first.id,
      photoIds: group.map((item) => item.id),
      photoAlt: alt,
    });
  }

  for (const letter of letters) {
    contentDates.push(letter.createdAt);
    entries.push({
      id: `letter:${letter.id}`,
      kind: 'letter',
      date: letter.createdAt.toISOString(),
      dateLabel: fullDate(letter.createdAt),
      periodLabel: monthLabel(letter.createdAt),
      title: letter.title?.trim() || LETTER_LABEL[letter.kind],
      description: excerpt(letter.body),
      photoId: null,
      photoIds: [],
      photoAlt: null,
    });
  }

  for (const track of tracks) {
    contentDates.push(track.createdAt);
    entries.push({
      id: `music:${track.id}`,
      kind: 'music',
      date: track.createdAt.toISOString(),
      dateLabel: fullDate(track.createdAt),
      periodLabel: monthLabel(track.createdAt),
      title: track.title?.trim() || 'Uma faixa',
      description: [track.artist, track.license].filter(Boolean).join(' · ') || null,
      photoId: null,
      photoIds: [],
      photoAlt: null,
    });
  }

  if (input.album.publishedAt) {
    entries.push({
      id: `publication:${input.album.id}`,
      kind: 'publication',
      date: input.album.publishedAt.toISOString(),
      dateLabel: fullDate(input.album.publishedAt),
      periodLabel: monthLabel(input.album.publishedAt),
      title: 'Publicado',
      description: 'O álbum ganhou um link público.',
      photoId: null,
      photoIds: [],
      photoAlt: null,
    });
  }

  entries.sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    const byKind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (byKind !== 0) return byKind;
    return a.id.localeCompare(b.id);
  });

  const firstAt = contentDates.length
    ? new Date(Math.min(...contentDates.map((date) => date.getTime())))
    : null;
  const lastAt = contentDates.length
    ? new Date(Math.max(...contentDates.map((date) => date.getTime())))
    : null;

  const monthKeys = new Set(contentDates.map(monthKey));
  const words = letters.reduce((total, letter) => total + wordCount(letter.body), 0);
  const firstPhoto = photos[0];
  const lastPhoto = photos.at(-1);
  const longestLetter = letters.reduce<{ id: string; title: string | null; words: number } | null>(
    (best, letter) => {
      const count = wordCount(letter.body);
      if (!best || count > best.words) {
        return { id: letter.id, title: letter.title, words: count };
      }
      return best;
    },
    null,
  );

  const warnings: RetrospectiveWarning[] = [];
  if (photos.length + letters.length + tracks.length === 0) warnings.push('empty_album');
  if (photos.length === 0) warnings.push('no_photos');
  if (monthKeys.size === 1 && photos.length + letters.length + tracks.length > 0) {
    warnings.push('single_month');
  }

  const range =
    firstAt && lastAt
      ? monthKey(firstAt) === monthKey(lastAt)
        ? capitalize(monthLabel(firstAt))
        : `${capitalize(monthLabel(firstAt))} — ${capitalize(monthLabel(lastAt))}`
      : 'Sem memórias ainda';

  return {
    albumId: input.album.id,
    title: input.album.title,
    generatedAt: (input.now ?? new Date()).toISOString(),
    range: {
      from: firstAt?.toISOString() ?? null,
      to: lastAt?.toISOString() ?? null,
      label: range,
    },
    stats: {
      photos: photos.length,
      letters: letters.length,
      tracks: tracks.length,
      people: people.length,
      words,
      months: monthKeys.size,
      firstAt: firstAt?.toISOString() ?? null,
      lastAt: lastAt?.toISOString() ?? null,
    },
    summary: buildSummary({
      photos: photos.length,
      letters: letters.length,
      tracks: tracks.length,
      people: people.length,
      words,
      months: monthKeys.size,
      from: firstAt,
      to: lastAt,
    }),
    entries,
    highlights: {
      firstPhoto: firstPhoto
        ? {
            photoId: firstPhoto.id,
            alt: firstPhoto.originalName?.trim() || 'Foto',
            date: firstPhoto.createdAt.toISOString(),
          }
        : null,
      lastPhoto: lastPhoto
        ? {
            photoId: lastPhoto.id,
            alt: lastPhoto.originalName?.trim() || 'Foto',
            date: lastPhoto.createdAt.toISOString(),
          }
        : null,
      longestLetter,
    },
    warnings,
  };
}

/**
 * Escolhe até `limit` entradas com foto, preservando a primeira, a última e
 * uma amostra regular do meio. É a seleção usada nos spreads `l22`.
 */
export function selectTimelineEntries(
  entries: RetrospectiveEntry[],
  limit = 6,
): RetrospectiveEntry[] {
  const withPhoto = entries.filter((entry) => Boolean(entry.photoId));
  if (limit <= 0 || withPhoto.length === 0) return [];
  if (limit === 1) return [withPhoto[0] as RetrospectiveEntry];
  if (withPhoto.length <= limit) return withPhoto;

  const picked: RetrospectiveEntry[] = [];
  const seen = new Set<number>();
  for (let index = 0; index < limit; index += 1) {
    const position = Math.round((index * (withPhoto.length - 1)) / (limit - 1));
    if (seen.has(position)) continue;
    seen.add(position);
    const entry = withPhoto[position];
    if (entry) picked.push(entry);
  }

  return picked;
}
