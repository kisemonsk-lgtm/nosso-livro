export type AlbumStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'DELETED';
export type PersonRole = 'CREATOR' | 'PARTNER' | 'HONOREE' | 'OTHER';
export type LetterKind =
  | 'DEDICATION'
  | 'EPIGRAPH'
  | 'VOW'
  | 'CONTRACT'
  | 'OPEN_WHEN'
  | 'QUOTE'
  | 'LETTER'
  | 'PLAYLIST_NOTE'
  | 'COLOPHON'
  | 'CUSTOM';

export type JsonObject = Record<string, unknown>;

export type ReportReason = 'PRIVACY' | 'HARASSMENT' | 'COPYRIGHT' | 'OTHER';
export type ReportStatus = 'OPEN' | 'REVIEWING' | 'ACTIONED' | 'DISMISSED';

export interface AlbumRecord {
  id: string;
  slug: string;
  status: AlbumStatus;
  title: string | null;
  locale: string;
  themeKey: string;
  settings: JsonObject;
  contentHash: string | null;
  editTokenHash: string;
  editTokenLookup: string | null;
  publicTokenHash: string | null;
  publicTokenLookup: string | null;
  publicTokenExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  expiresAt: Date | null;
  deletedAt: Date | null;
}

export interface PersonRecord {
  id: string;
  albumId: string;
  role: PersonRole;
  name: string;
  relation: string | null;
  order: number;
  createdAt: Date;
}

export interface SpreadRecord {
  id: string;
  albumId: string;
  chapterId: string | null;
  layoutId: string;
  order: number;
  locked: boolean;
  data: JsonObject;
  printData: JsonObject | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LetterRecord {
  id: string;
  albumId: string;
  spreadId: string | null;
  kind: LetterKind;
  title: string | null;
  body: string;
  aiAssisted: boolean;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

export type AssetKind = 'IMAGE' | 'AUDIO';
export type AssetStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

export interface AssetRecord {
  id: string;
  albumId: string | null;
  kind: AssetKind;
  status: AssetStatus;
  bucket: string;
  storageKey: string;
  originalName: string | null;
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  blurhash: string | null;
  phash: string | null;
  checksum: string | null;
  waveform: unknown;
  attempts: number;
  error: string | null;
  processedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AssetVariantRecord {
  id: string;
  assetId: string;
  label: string;
  format: string;
  width: number | null;
  height: number | null;
  storageKey: string;
  bytes: number;
  createdAt: Date;
}

export interface MusicTrackRecord {
  id: string;
  title: string;
  artist: string;
  license: string;
  licenseUrl: string | null;
  audioKey: string;
  durationMs: number;
  active: boolean;
  createdAt: Date;
}

export interface AlbumTrackRecord {
  id: string;
  albumId: string;
  trackId: string | null;
  assetId: string | null;
  title: string | null;
  artist: string | null;
  license: string | null;
  licenseUrl: string | null;
  clipKey: string | null;
  order: number;
  gainDb: number;
  startMs: number;
  endMs: number | null;
  fadeInMs: number;
  fadeOutMs: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DraftRecord {
  id: string;
  albumId: string | null;
  cookieHash: string;
  payload: JsonObject;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
}

export interface AuditEntry {
  actorType: 'CREATOR' | 'ADMIN' | 'SYSTEM' | 'ANONYMOUS';
  actorId?: string | null;
  albumId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: JsonObject;
}

export interface AuditRecord extends AuditEntry {
  id: string;
  albumId: string | null;
  createdAt: Date;
}

export interface ReportRecord {
  id: string;
  albumId: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  resolutionNote: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface LlmUsageRecord {
  id: string;
  albumId: string | null;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  contextHash: string;
  createdAt: Date;
}

/** Projeção pública: nunca inclui hashes, lookups ou segredos. */
export interface PublicAlbum {
  slug: string;
  title: string | null;
  locale: string;
  themeKey: string;
  settings: JsonObject;
  publishedAt: string | null;
  expiresAt: string | null;
  people: Array<{ name: string; role: PersonRole; relation: string | null; order: number }>;
  spreads: Array<{
    id: string;
    layoutId: string;
    order: number;
    locked: boolean;
    data: JsonObject;
  }>;
  letters: Array<{
    id: string;
    kind: LetterKind;
    title: string | null;
    body: string;
    order: number;
  }>;
}
