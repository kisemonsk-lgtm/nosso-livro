import {
  Prisma,
  PrismaClient,
  type Album,
  type AlbumTrack,
  type Asset,
  type AssetVariant,
  type AuditLog,
  type Draft,
  type Letter,
  type LlmUsage,
  type MusicTrack,
  type Person,
  type Report,
  type Spread,
} from '@prisma/client';
import { prisma as defaultPrisma } from '@/lib/db';
import type {
  AlbumRecord,
  AlbumTrackRecord,
  AssetRecord,
  AssetVariantRecord,
  AuditEntry,
  AuditRecord,
  DraftRecord,
  JsonObject,
  LetterRecord,
  LlmUsageRecord,
  MusicTrackRecord,
  PersonRecord,
  ReportReason,
  ReportRecord,
  SpreadRecord,
} from './domain';
import type {
  CreateAlbumInput,
  CreateAlbumTrackInput,
  CreateAssetInput,
  CreateDraftInput,
  CreateLetterInput,
  CreateLlmUsageInput,
  CreateMusicTrackInput,
  CreatePersonInput,
  CreateReportInput,
  CreateSpreadInput,
  Store,
  TrustStats,
  UpdateAlbumPatch,
  UpdateAlbumTrackPatch,
  UpdateAssetPatch,
  UpdateDraftPatch,
  UpdateLetterPatch,
  UpdatePersonPatch,
  UpdateReportPatch,
  UpdateSpreadPatch,
  UpsertAssetVariantInput,
} from './store';

type PrismaLike = PrismaClient;

function jsonObject(value: Prisma.JsonValue | null | undefined): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as JsonObject;
}

function toAlbum(row: Album): AlbumRecord {
  return {
    id: row.id,
    slug: row.slug,
    status: row.status,
    title: row.title,
    locale: row.locale,
    themeKey: row.themeKey,
    settings: jsonObject(row.settings),
    contentHash: row.contentHash,
    editTokenHash: row.editTokenHash,
    editTokenLookup: row.editTokenLookup,
    publicTokenHash: row.publicTokenHash,
    publicTokenLookup: row.publicTokenLookup,
    publicTokenExpiresAt: row.publicTokenExpiresAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
    expiresAt: row.expiresAt,
    deletedAt: row.deletedAt,
  };
}

function toPerson(row: Person): PersonRecord {
  return { ...row, role: row.role };
}

function toSpread(row: Spread): SpreadRecord {
  return {
    ...row,
    data: jsonObject(row.data),
    printData: row.printData === null ? null : jsonObject(row.printData),
  };
}

function toLetter(row: Letter): LetterRecord {
  return { ...row, kind: row.kind };
}

function toDraft(row: Draft): DraftRecord {
  return { ...row, payload: jsonObject(row.payload) };
}

function toAsset(row: Asset): AssetRecord {
  return {
    ...row,
    waveform: row.waveform ?? null,
  };
}

function toVariant(row: AssetVariant): AssetVariantRecord {
  return { ...row };
}

function toMusicTrack(row: MusicTrack): MusicTrackRecord {
  return { ...row };
}

function toAlbumTrack(row: AlbumTrack): AlbumTrackRecord {
  return { ...row };
}

function toLlmUsage(row: LlmUsage): LlmUsageRecord {
  return { ...row };
}

function toReport(row: Report): ReportRecord {
  return {
    id: row.id,
    albumId: row.albumId,
    reason: row.reason as ReportReason,
    details: row.details,
    status: row.status,
    resolutionNote: row.resolutionNote,
    createdAt: row.createdAt,
    resolvedAt: row.resolvedAt,
  };
}

function toAudit(row: AuditLog): AuditRecord {
  return {
    id: row.id,
    actorType: row.actorType,
    actorId: row.actorId,
    albumId: row.albumId,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata: jsonObject(row.metadata),
    createdAt: row.createdAt,
  };
}

function albumData(patch: UpdateAlbumPatch): Prisma.AlbumUpdateInput {
  const data: Prisma.AlbumUpdateInput = {};

  if (patch.title !== undefined) data.title = patch.title;
  if (patch.locale !== undefined) data.locale = patch.locale;
  if (patch.themeKey !== undefined) data.themeKey = patch.themeKey;
  if (patch.settings !== undefined) data.settings = patch.settings as Prisma.InputJsonValue;
  if (patch.status !== undefined) data.status = patch.status;
  if (patch.contentHash !== undefined) data.contentHash = patch.contentHash;
  if (patch.publicTokenHash !== undefined) data.publicTokenHash = patch.publicTokenHash;
  if (patch.publicTokenLookup !== undefined) data.publicTokenLookup = patch.publicTokenLookup;
  if (patch.publicTokenExpiresAt !== undefined) {
    data.publicTokenExpiresAt = patch.publicTokenExpiresAt;
  }
  if (patch.publishedAt !== undefined) data.publishedAt = patch.publishedAt;
  if (patch.deletedAt !== undefined) data.deletedAt = patch.deletedAt;

  return data;
}

export class PrismaStore implements Store {
  constructor(private readonly db: PrismaLike = defaultPrisma) {}

  async createAlbum(input: CreateAlbumInput): Promise<AlbumRecord> {
    const row = await this.db.album.create({
      data: {
        slug: input.slug,
        title: input.title ?? null,
        locale: input.locale,
        themeKey: input.themeKey,
        settings: (input.settings ?? {}) as Prisma.InputJsonValue,
        editTokenHash: input.editTokenHash,
        editTokenLookup: input.editTokenLookup,
      },
    });
    return toAlbum(row);
  }

  async findAlbumById(id: string): Promise<AlbumRecord | null> {
    const row = await this.db.album.findUnique({ where: { id } });
    return row ? toAlbum(row) : null;
  }

  async findAlbumBySlug(slug: string): Promise<AlbumRecord | null> {
    const row = await this.db.album.findUnique({ where: { slug } });
    return row ? toAlbum(row) : null;
  }

  async findAlbumByEditLookup(lookup: string): Promise<AlbumRecord | null> {
    const row = await this.db.album.findUnique({ where: { editTokenLookup: lookup } });
    return row ? toAlbum(row) : null;
  }

  async findAlbumByPublicLookup(lookup: string): Promise<AlbumRecord | null> {
    const row = await this.db.album.findUnique({ where: { publicTokenLookup: lookup } });
    return row ? toAlbum(row) : null;
  }

  async updateAlbum(id: string, patch: UpdateAlbumPatch): Promise<AlbumRecord> {
    const row = await this.db.album.update({ where: { id }, data: albumData(patch) });
    return toAlbum(row);
  }

  async softDeleteAlbum(id: string, at: Date): Promise<void> {
    await this.db.album.update({
      where: { id },
      data: {
        status: 'DELETED',
        deletedAt: at,
        publicTokenHash: null,
        publicTokenLookup: null,
        publicTokenExpiresAt: null,
        publishedAt: null,
      },
    });
  }

  async createPerson(input: CreatePersonInput): Promise<PersonRecord> {
    const row = await this.db.person.create({
      data: {
        albumId: input.albumId,
        role: input.role,
        name: input.name,
        relation: input.relation ?? null,
        order: input.order,
      },
    });
    return toPerson(row);
  }

  async listPeople(albumId: string): Promise<PersonRecord[]> {
    const rows = await this.db.person.findMany({
      where: { albumId },
      orderBy: { order: 'asc' },
    });
    return rows.map(toPerson);
  }

  async updatePerson(
    albumId: string,
    personId: string,
    patch: UpdatePersonPatch,
  ): Promise<PersonRecord | null> {
    const result = await this.db.person.updateMany({
      where: { id: personId, albumId },
      data: patch,
    });
    if (result.count === 0) return null;
    const row = await this.db.person.findUnique({ where: { id: personId } });
    return row ? toPerson(row) : null;
  }

  async deletePerson(albumId: string, personId: string): Promise<boolean> {
    const result = await this.db.person.deleteMany({ where: { id: personId, albumId } });
    return result.count > 0;
  }

  async createSpread(input: CreateSpreadInput): Promise<SpreadRecord> {
    const row = await this.db.spread.create({
      data: {
        albumId: input.albumId,
        chapterId: input.chapterId ?? null,
        layoutId: input.layoutId,
        order: input.order,
        locked: input.locked ?? false,
        data: input.data as Prisma.InputJsonValue,
        printData:
          input.printData === undefined || input.printData === null
            ? Prisma.JsonNull
            : (input.printData as Prisma.InputJsonValue),
      },
    });
    return toSpread(row);
  }

  async updateSpread(
    albumId: string,
    spreadId: string,
    patch: UpdateSpreadPatch,
  ): Promise<SpreadRecord | null> {
    const data: Prisma.SpreadUncheckedUpdateManyInput = {};
    if (patch.chapterId !== undefined) data.chapterId = patch.chapterId;
    if (patch.layoutId !== undefined) data.layoutId = patch.layoutId;
    if (patch.order !== undefined) data.order = patch.order;
    if (patch.locked !== undefined) data.locked = patch.locked;
    if (patch.data !== undefined) data.data = patch.data as Prisma.InputJsonValue;
    if (patch.printData !== undefined) {
      data.printData = (patch.printData ?? Prisma.JsonNull) as Prisma.InputJsonValue;
    }

    const result = await this.db.spread.updateMany({ where: { id: spreadId, albumId }, data });
    if (result.count === 0) return null;
    const row = await this.db.spread.findUnique({ where: { id: spreadId } });
    return row ? toSpread(row) : null;
  }

  async deleteSpread(albumId: string, spreadId: string): Promise<boolean> {
    const result = await this.db.spread.deleteMany({ where: { id: spreadId, albumId } });
    return result.count > 0;
  }

  async listSpreads(albumId: string): Promise<SpreadRecord[]> {
    const rows = await this.db.spread.findMany({
      where: { albumId },
      orderBy: { order: 'asc' },
    });
    return rows.map(toSpread);
  }

  async reorderSpreads(albumId: string, ids: string[]): Promise<void> {
    await this.db.$transaction(async (tx) => {
      await tx.spread.updateMany({
        where: { albumId },
        data: { order: { decrement: 1_000_000 } },
      });

      for (const [index, id] of ids.entries()) {
        await tx.spread.updateMany({ where: { id, albumId }, data: { order: index } });
      }
    });
  }

  async createLetter(input: CreateLetterInput): Promise<LetterRecord> {
    const row = await this.db.letter.create({
      data: {
        albumId: input.albumId,
        spreadId: input.spreadId ?? null,
        kind: input.kind,
        title: input.title ?? null,
        body: input.body,
        aiAssisted: input.aiAssisted ?? false,
        order: input.order,
      },
    });
    return toLetter(row);
  }

  async listLetters(albumId: string): Promise<LetterRecord[]> {
    const rows = await this.db.letter.findMany({
      where: { albumId },
      orderBy: { order: 'asc' },
    });
    return rows.map(toLetter);
  }

  async updateLetter(
    albumId: string,
    letterId: string,
    patch: UpdateLetterPatch,
  ): Promise<LetterRecord | null> {
    const result = await this.db.letter.updateMany({
      where: { id: letterId, albumId },
      data: patch,
    });
    if (result.count === 0) return null;
    const row = await this.db.letter.findUnique({ where: { id: letterId } });
    return row ? toLetter(row) : null;
  }

  async deleteLetter(albumId: string, letterId: string): Promise<boolean> {
    const result = await this.db.letter.deleteMany({ where: { id: letterId, albumId } });
    return result.count > 0;
  }

  async findDraftByHash(cookieHash: string): Promise<DraftRecord | null> {
    const row = await this.db.draft.findUnique({ where: { cookieHash } });
    return row ? toDraft(row) : null;
  }

  async createDraft(input: CreateDraftInput): Promise<DraftRecord> {
    const row = await this.db.draft.create({
      data: {
        cookieHash: input.cookieHash,
        payload: input.payload as Prisma.InputJsonValue,
        expiresAt: input.expiresAt,
      },
    });
    return toDraft(row);
  }

  async updateDraft(id: string, patch: UpdateDraftPatch): Promise<DraftRecord> {
    const row = await this.db.draft.update({
      where: { id },
      data: {
        payload: patch.payload as Prisma.InputJsonValue,
        revision: patch.revision,
        expiresAt: patch.expiresAt,
        ...(patch.albumId === undefined ? {} : { albumId: patch.albumId }),
      },
    });
    return toDraft(row);
  }

  async attachDraft(id: string, albumId: string): Promise<void> {
    await this.db.draft.update({ where: { id }, data: { albumId } });
  }

  async createAsset(input: CreateAssetInput): Promise<AssetRecord> {
    const row = await this.db.asset.create({
      data: {
        albumId: input.albumId,
        kind: input.kind,
        bucket: input.bucket,
        storageKey: input.storageKey,
        originalName: input.originalName ?? null,
        mime: input.mime,
        bytes: input.bytes,
      },
    });
    return toAsset(row);
  }

  async findAsset(id: string): Promise<AssetRecord | null> {
    const row = await this.db.asset.findUnique({ where: { id } });
    return row ? toAsset(row) : null;
  }

  async updateAsset(id: string, patch: UpdateAssetPatch): Promise<AssetRecord> {
    const data: Prisma.AssetUpdateInput = {};

    if (patch.status !== undefined) data.status = patch.status;
    if (patch.mime !== undefined) data.mime = patch.mime;
    if (patch.bytes !== undefined) data.bytes = patch.bytes;
    if (patch.width !== undefined) data.width = patch.width;
    if (patch.height !== undefined) data.height = patch.height;
    if (patch.durationMs !== undefined) data.durationMs = patch.durationMs;
    if (patch.blurhash !== undefined) data.blurhash = patch.blurhash;
    if (patch.phash !== undefined) data.phash = patch.phash;
    if (patch.checksum !== undefined) data.checksum = patch.checksum;
    if (patch.attempts !== undefined) data.attempts = patch.attempts;
    if (patch.error !== undefined) data.error = patch.error;
    if (patch.processedAt !== undefined) data.processedAt = patch.processedAt;
    if (patch.waveform !== undefined) {
      data.waveform =
        patch.waveform === null ? Prisma.JsonNull : (patch.waveform as Prisma.InputJsonValue);
    }

    const row = await this.db.asset.update({ where: { id }, data });
    return toAsset(row);
  }

  async listAssets(albumId: string): Promise<AssetRecord[]> {
    const rows = await this.db.asset.findMany({
      where: { albumId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toAsset);
  }

  async countAssets(albumId: string, kind: 'IMAGE' | 'AUDIO'): Promise<number> {
    return this.db.asset.count({ where: { albumId, kind } });
  }

  async upsertVariant(input: UpsertAssetVariantInput): Promise<AssetVariantRecord> {
    const row = await this.db.assetVariant.upsert({
      where: {
        assetId_label_format: {
          assetId: input.assetId,
          label: input.label,
          format: input.format,
        },
      },
      create: {
        assetId: input.assetId,
        label: input.label,
        format: input.format,
        width: input.width ?? null,
        height: input.height ?? null,
        storageKey: input.storageKey,
        bytes: input.bytes,
      },
      update: {
        width: input.width ?? null,
        height: input.height ?? null,
        storageKey: input.storageKey,
        bytes: input.bytes,
      },
    });
    return toVariant(row);
  }

  async listVariants(assetId: string): Promise<AssetVariantRecord[]> {
    const rows = await this.db.assetVariant.findMany({
      where: { assetId },
      orderBy: [{ label: 'asc' }, { format: 'asc' }],
    });
    return rows.map(toVariant);
  }

  async createMusicTrack(input: CreateMusicTrackInput): Promise<MusicTrackRecord> {
    const row = await this.db.musicTrack.create({
      data: {
        title: input.title,
        artist: input.artist,
        license: input.license,
        licenseUrl: input.licenseUrl ?? null,
        audioKey: input.audioKey,
        durationMs: input.durationMs,
        active: input.active ?? true,
      },
    });
    return toMusicTrack(row);
  }

  async listMusicTracks(options: { activeOnly?: boolean } = {}): Promise<MusicTrackRecord[]> {
    const rows = await this.db.musicTrack.findMany({
      where: options.activeOnly ? { active: true } : {},
      orderBy: [{ createdAt: 'asc' }, { title: 'asc' }],
    });
    return rows.map(toMusicTrack);
  }

  async findMusicTrack(id: string): Promise<MusicTrackRecord | null> {
    const row = await this.db.musicTrack.findUnique({ where: { id } });
    return row ? toMusicTrack(row) : null;
  }

  async createAlbumTrack(input: CreateAlbumTrackInput): Promise<AlbumTrackRecord> {
    const row = await this.db.albumTrack.create({
      data: {
        albumId: input.albumId,
        trackId: input.trackId ?? null,
        assetId: input.assetId ?? null,
        title: input.title ?? null,
        artist: input.artist ?? null,
        license: input.license ?? null,
        licenseUrl: input.licenseUrl ?? null,
        clipKey: input.clipKey ?? null,
        order: input.order,
        gainDb: input.gainDb ?? 0,
        startMs: input.startMs ?? 0,
        endMs: input.endMs ?? null,
        fadeInMs: input.fadeInMs ?? 1200,
        fadeOutMs: input.fadeOutMs ?? 2000,
      },
    });
    return toAlbumTrack(row);
  }

  async listAlbumTracks(albumId: string): Promise<AlbumTrackRecord[]> {
    const rows = await this.db.albumTrack.findMany({
      where: { albumId },
      orderBy: { order: 'asc' },
    });
    return rows.map(toAlbumTrack);
  }

  async findAlbumTrack(albumId: string, albumTrackId: string): Promise<AlbumTrackRecord | null> {
    const row = await this.db.albumTrack.findFirst({
      where: { id: albumTrackId, albumId },
    });
    return row ? toAlbumTrack(row) : null;
  }

  async updateAlbumTrack(
    albumId: string,
    albumTrackId: string,
    patch: UpdateAlbumTrackPatch,
  ): Promise<AlbumTrackRecord | null> {
    const data: Prisma.AlbumTrackUncheckedUpdateManyInput = {};
    if (patch.title !== undefined) data.title = patch.title;
    if (patch.artist !== undefined) data.artist = patch.artist;
    if (patch.license !== undefined) data.license = patch.license;
    if (patch.licenseUrl !== undefined) data.licenseUrl = patch.licenseUrl;
    if (patch.clipKey !== undefined) data.clipKey = patch.clipKey;
    if (patch.gainDb !== undefined) data.gainDb = patch.gainDb;
    if (patch.startMs !== undefined) data.startMs = patch.startMs;
    if (patch.endMs !== undefined) data.endMs = patch.endMs;
    if (patch.fadeInMs !== undefined) data.fadeInMs = patch.fadeInMs;
    if (patch.fadeOutMs !== undefined) data.fadeOutMs = patch.fadeOutMs;

    const result = await this.db.albumTrack.updateMany({
      where: { id: albumTrackId, albumId },
      data,
    });
    if (result.count === 0) return null;

    const row = await this.db.albumTrack.findUnique({ where: { id: albumTrackId } });
    return row ? toAlbumTrack(row) : null;
  }

  async deleteAlbumTrack(albumId: string, albumTrackId: string): Promise<boolean> {
    const result = await this.db.albumTrack.deleteMany({
      where: { id: albumTrackId, albumId },
    });
    return result.count > 0;
  }

  async reorderAlbumTracks(albumId: string, ids: string[]): Promise<void> {
    await this.db.$transaction(async (tx) => {
      await tx.albumTrack.updateMany({
        where: { albumId },
        data: { order: { decrement: 1_000_000 } },
      });

      for (const [index, id] of ids.entries()) {
        await tx.albumTrack.updateMany({ where: { id, albumId }, data: { order: index } });
      }
    });
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    await this.db.auditLog.create({
      data: {
        actorType: entry.actorType,
        actorId: entry.actorId ?? null,
        albumId: entry.albumId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        metadata: (entry.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  }

  async listAudit(
    options: { albumId?: string | null; limit?: number } = {},
  ): Promise<AuditRecord[]> {
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
    const rows = await this.db.auditLog.findMany({
      where: options.albumId === undefined ? {} : { albumId: options.albumId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });

    return rows.map(toAudit);
  }

  async createReport(input: CreateReportInput): Promise<ReportRecord> {
    const row = await this.db.report.create({
      data: {
        albumId: input.albumId,
        reason: input.reason,
        details: input.details ?? null,
      },
    });
    return toReport(row);
  }

  async findReport(albumId: string, reportId: string): Promise<ReportRecord | null> {
    const row = await this.db.report.findFirst({ where: { id: reportId, albumId } });
    return row ? toReport(row) : null;
  }

  async listReports(
    albumId: string,
    options: { status?: ReportRecord['status'] } = {},
  ): Promise<ReportRecord[]> {
    const rows = await this.db.report.findMany({
      where: { albumId, ...(options.status ? { status: options.status } : {}) },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toReport);
  }

  async updateReport(
    albumId: string,
    reportId: string,
    patch: UpdateReportPatch,
  ): Promise<ReportRecord | null> {
    const result = await this.db.report.updateMany({
      where: { id: reportId, albumId },
      data: {
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.resolutionNote !== undefined ? { resolutionNote: patch.resolutionNote } : {}),
        ...(patch.resolvedAt !== undefined ? { resolvedAt: patch.resolvedAt } : {}),
      },
    });

    if (result.count === 0) return null;
    return this.findReport(albumId, reportId);
  }

  async listRetentionCandidates(before: Date): Promise<AlbumRecord[]> {
    const rows = await this.db.album.findMany({
      where: { status: 'DELETED', deletedAt: { lte: before } },
      orderBy: { deletedAt: 'asc' },
    });
    return rows.map(toAlbum);
  }

  async purgeAlbum(albumId: string): Promise<void> {
    await this.db.$transaction(async (tx) => {
      await tx.asset.deleteMany({ where: { albumId } });
      await tx.album.deleteMany({ where: { id: albumId } });
    });
  }

  async listAbandonedAssets(before: Date): Promise<AssetRecord[]> {
    const rows = await this.db.asset.findMany({
      where: {
        createdAt: { lt: before },
        OR: [{ albumId: null }, { status: { in: ['PENDING', 'PROCESSING', 'FAILED'] } }],
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toAsset);
  }

  async purgeAsset(assetId: string): Promise<void> {
    await this.db.asset.deleteMany({ where: { id: assetId } });
  }

  async countExpiredDrafts(before: Date): Promise<number> {
    return this.db.draft.count({ where: { expiresAt: { lt: before } } });
  }

  async deleteExpiredDrafts(before: Date): Promise<number> {
    const result = await this.db.draft.deleteMany({ where: { expiresAt: { lt: before } } });
    return result.count;
  }

  async countResolvedReportsBefore(before: Date): Promise<number> {
    return this.db.report.count({
      where: {
        createdAt: { lt: before },
        status: { in: ['ACTIONED', 'DISMISSED'] },
      },
    });
  }

  async deleteResolvedReportsBefore(before: Date): Promise<number> {
    const result = await this.db.report.deleteMany({
      where: {
        createdAt: { lt: before },
        status: { in: ['ACTIONED', 'DISMISSED'] },
      },
    });
    return result.count;
  }

  async trustStats(): Promise<TrustStats> {
    const [albumGroups, reportGroups, auditEntries] = await Promise.all([
      this.db.album.groupBy({ by: ['status'], _count: { _all: true } }),
      this.db.report.groupBy({ by: ['status'], _count: { _all: true } }),
      this.db.auditLog.count(),
    ]);

    const albums: TrustStats['albums'] = {
      DRAFT: 0,
      PUBLISHED: 0,
      UNPUBLISHED: 0,
      DELETED: 0,
    };
    for (const group of albumGroups) albums[group.status] = group._count._all;

    const reports: TrustStats['reports'] = {
      OPEN: 0,
      REVIEWING: 0,
      ACTIONED: 0,
      DISMISSED: 0,
    };
    for (const group of reportGroups) reports[group.status] = group._count._all;

    return { albums, reports, auditEntries };
  }

  async createLlmUsage(input: CreateLlmUsageInput): Promise<LlmUsageRecord> {
    const row = await this.db.llmUsage.create({ data: input });
    return toLlmUsage(row);
  }

  async countLlmUsageSince(albumId: string, since: Date): Promise<number> {
    return this.db.llmUsage.count({
      where: { albumId, createdAt: { gte: since } },
    });
  }
}
