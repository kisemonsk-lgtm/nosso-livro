import type {
  AlbumRecord,
  AlbumStatus,
  AlbumTrackRecord,
  AssetKind,
  AssetRecord,
  AssetStatus,
  AssetVariantRecord,
  AuditEntry,
  AuditRecord,
  DraftRecord,
  JsonObject,
  LetterKind,
  LetterRecord,
  LlmUsageRecord,
  MusicTrackRecord,
  PersonRecord,
  PersonRole,
  ReportReason,
  ReportRecord,
  ReportStatus,
  SpreadRecord,
} from './domain';

export interface CreateAlbumInput {
  slug: string;
  title?: string | null;
  locale: string;
  themeKey: string;
  settings?: JsonObject;
  editTokenHash: string;
  editTokenLookup: string;
}

export interface UpdateAlbumPatch {
  title?: string | null;
  locale?: string;
  themeKey?: string;
  settings?: JsonObject;
  status?: AlbumRecord['status'];
  contentHash?: string | null;
  publicTokenHash?: string | null;
  publicTokenLookup?: string | null;
  publicTokenExpiresAt?: Date | null;
  publishedAt?: Date | null;
  deletedAt?: Date | null;
}

export interface CreatePersonInput {
  albumId: string;
  role: PersonRole;
  name: string;
  relation?: string | null;
  order: number;
}

export interface UpdatePersonPatch {
  role?: PersonRole;
  name?: string;
  relation?: string | null;
  order?: number;
}

export interface CreateSpreadInput {
  albumId: string;
  chapterId?: string | null;
  layoutId: string;
  order: number;
  locked?: boolean;
  data: JsonObject;
  printData?: JsonObject | null;
}

export interface UpdateSpreadPatch {
  chapterId?: string | null;
  layoutId?: string;
  order?: number;
  locked?: boolean;
  data?: JsonObject;
  printData?: JsonObject | null;
}

export interface CreateLetterInput {
  albumId: string;
  spreadId?: string | null;
  kind: LetterKind;
  title?: string | null;
  body: string;
  aiAssisted?: boolean;
  order: number;
}

export interface UpdateLetterPatch {
  spreadId?: string | null;
  kind?: LetterKind;
  title?: string | null;
  body?: string;
  aiAssisted?: boolean;
  order?: number;
}

export interface CreateDraftInput {
  cookieHash: string;
  payload: JsonObject;
  expiresAt: Date;
}

export interface CreateLlmUsageInput {
  albumId: string | null;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  contextHash: string;
  createdAt?: Date;
}

export interface CreateAssetInput {
  albumId: string | null;
  kind: AssetKind;
  bucket: string;
  storageKey: string;
  originalName?: string | null;
  mime: string;
  bytes: number;
}

export interface UpdateAssetPatch {
  status?: AssetStatus;
  mime?: string;
  bytes?: number;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
  blurhash?: string | null;
  phash?: string | null;
  checksum?: string | null;
  waveform?: unknown;
  attempts?: number;
  error?: string | null;
  processedAt?: Date | null;
}

export interface UpsertAssetVariantInput {
  assetId: string;
  label: string;
  format: string;
  width?: number | null;
  height?: number | null;
  storageKey: string;
  bytes: number;
}

export interface CreateMusicTrackInput {
  title: string;
  artist: string;
  license: string;
  licenseUrl?: string | null;
  audioKey: string;
  durationMs: number;
  active?: boolean;
}

export interface CreateAlbumTrackInput {
  albumId: string;
  trackId?: string | null;
  assetId?: string | null;
  title?: string | null;
  artist?: string | null;
  license?: string | null;
  licenseUrl?: string | null;
  clipKey?: string | null;
  order: number;
  gainDb?: number;
  startMs?: number;
  endMs?: number | null;
  fadeInMs?: number;
  fadeOutMs?: number;
}

export interface UpdateAlbumTrackPatch {
  title?: string | null;
  artist?: string | null;
  license?: string | null;
  licenseUrl?: string | null;
  clipKey?: string | null;
  gainDb?: number;
  startMs?: number;
  endMs?: number | null;
  fadeInMs?: number;
  fadeOutMs?: number;
}

export interface UpdateDraftPatch {
  payload: JsonObject;
  revision: number;
  expiresAt: Date;
  albumId?: string | null;
}

export interface CreateReportInput {
  albumId: string;
  reason: ReportReason;
  details?: string | null;
}

export interface UpdateReportPatch {
  status?: ReportStatus;
  resolutionNote?: string | null;
  resolvedAt?: Date | null;
}

export interface TrustStats {
  albums: Record<AlbumStatus, number>;
  reports: Record<ReportStatus, number>;
  auditEntries: number;
}

/**
 * Fronteira única com a persistência. Os serviços nunca importam Prisma.
 * Isso permite testar regra de negócio com um store em memória e trocar
 * Postgres por outro banco sem tocar nos serviços.
 */
export interface Store {
  createAlbum(input: CreateAlbumInput): Promise<AlbumRecord>;
  findAlbumById(id: string): Promise<AlbumRecord | null>;
  findAlbumBySlug(slug: string): Promise<AlbumRecord | null>;
  findAlbumByEditLookup(lookup: string): Promise<AlbumRecord | null>;
  findAlbumByPublicLookup(lookup: string): Promise<AlbumRecord | null>;
  updateAlbum(id: string, patch: UpdateAlbumPatch): Promise<AlbumRecord>;
  softDeleteAlbum(id: string, at: Date): Promise<void>;

  createPerson(input: CreatePersonInput): Promise<PersonRecord>;
  listPeople(albumId: string): Promise<PersonRecord[]>;
  updatePerson(
    albumId: string,
    personId: string,
    patch: UpdatePersonPatch,
  ): Promise<PersonRecord | null>;
  deletePerson(albumId: string, personId: string): Promise<boolean>;

  createSpread(input: CreateSpreadInput): Promise<SpreadRecord>;
  updateSpread(
    albumId: string,
    spreadId: string,
    patch: UpdateSpreadPatch,
  ): Promise<SpreadRecord | null>;
  deleteSpread(albumId: string, spreadId: string): Promise<boolean>;
  listSpreads(albumId: string): Promise<SpreadRecord[]>;
  reorderSpreads(albumId: string, ids: string[]): Promise<void>;

  createLetter(input: CreateLetterInput): Promise<LetterRecord>;
  listLetters(albumId: string): Promise<LetterRecord[]>;
  updateLetter(
    albumId: string,
    letterId: string,
    patch: UpdateLetterPatch,
  ): Promise<LetterRecord | null>;
  deleteLetter(albumId: string, letterId: string): Promise<boolean>;

  findDraftByHash(cookieHash: string): Promise<DraftRecord | null>;
  createDraft(input: CreateDraftInput): Promise<DraftRecord>;
  updateDraft(id: string, patch: UpdateDraftPatch): Promise<DraftRecord>;
  attachDraft(id: string, albumId: string): Promise<void>;

  createAsset(input: CreateAssetInput): Promise<AssetRecord>;
  findAsset(id: string): Promise<AssetRecord | null>;
  updateAsset(id: string, patch: UpdateAssetPatch): Promise<AssetRecord>;
  listAssets(albumId: string): Promise<AssetRecord[]>;
  countAssets(albumId: string, kind: AssetKind): Promise<number>;
  upsertVariant(input: UpsertAssetVariantInput): Promise<AssetVariantRecord>;
  listVariants(assetId: string): Promise<AssetVariantRecord[]>;

  createMusicTrack(input: CreateMusicTrackInput): Promise<MusicTrackRecord>;
  listMusicTracks(options?: { activeOnly?: boolean }): Promise<MusicTrackRecord[]>;
  findMusicTrack(id: string): Promise<MusicTrackRecord | null>;

  createAlbumTrack(input: CreateAlbumTrackInput): Promise<AlbumTrackRecord>;
  listAlbumTracks(albumId: string): Promise<AlbumTrackRecord[]>;
  findAlbumTrack(albumId: string, albumTrackId: string): Promise<AlbumTrackRecord | null>;
  updateAlbumTrack(
    albumId: string,
    albumTrackId: string,
    patch: UpdateAlbumTrackPatch,
  ): Promise<AlbumTrackRecord | null>;
  deleteAlbumTrack(albumId: string, albumTrackId: string): Promise<boolean>;
  reorderAlbumTracks(albumId: string, ids: string[]): Promise<void>;

  createLlmUsage(input: CreateLlmUsageInput): Promise<LlmUsageRecord>;
  countLlmUsageSince(albumId: string, since: Date): Promise<number>;

  createReport(input: CreateReportInput): Promise<ReportRecord>;
  findReport(albumId: string, reportId: string): Promise<ReportRecord | null>;
  listReports(albumId: string, options?: { status?: ReportStatus }): Promise<ReportRecord[]>;
  updateReport(
    albumId: string,
    reportId: string,
    patch: UpdateReportPatch,
  ): Promise<ReportRecord | null>;

  appendAudit(entry: AuditEntry): Promise<void>;
  listAudit(options?: { albumId?: string | null; limit?: number }): Promise<AuditRecord[]>;

  listRetentionCandidates(before: Date): Promise<AlbumRecord[]>;
  purgeAlbum(albumId: string): Promise<void>;
  listAbandonedAssets(before: Date): Promise<AssetRecord[]>;
  purgeAsset(assetId: string): Promise<void>;

  countExpiredDrafts(before: Date): Promise<number>;
  deleteExpiredDrafts(before: Date): Promise<number>;
  countResolvedReportsBefore(before: Date): Promise<number>;
  deleteResolvedReportsBefore(before: Date): Promise<number>;

  trustStats(): Promise<TrustStats>;
}
