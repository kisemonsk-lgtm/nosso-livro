import { randomUUID } from 'node:crypto';
import type {
  AlbumRecord,
  AlbumTrackRecord,
  AssetRecord,
  AssetVariantRecord,
  AuditEntry,
  AuditRecord,
  DraftRecord,
  LetterRecord,
  LlmUsageRecord,
  MusicTrackRecord,
  PersonRecord,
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

function clone<T>(value: T): T {
  return structuredClone(value);
}

/**
 * Store em memória para testes de regra de negócio. Não é usado em runtime.
 * Mantém as mesmas garantias de escopo por albumId que o store Prisma.
 */
export class MemoryStore implements Store {
  private albums = new Map<string, AlbumRecord>();
  private people = new Map<string, PersonRecord>();
  private spreads = new Map<string, SpreadRecord>();
  private letters = new Map<string, LetterRecord>();
  private drafts = new Map<string, DraftRecord>();
  private assets = new Map<string, AssetRecord>();
  private variants = new Map<string, AssetVariantRecord>();
  private musicTracks = new Map<string, MusicTrackRecord>();
  private albumTracks = new Map<string, AlbumTrackRecord>();
  private reports = new Map<string, ReportRecord>();
  readonly audits: AuditRecord[] = [];
  readonly llmUsage: LlmUsageRecord[] = [];

  async createAlbum(input: CreateAlbumInput): Promise<AlbumRecord> {
    if ([...this.albums.values()].some((album) => album.slug === input.slug)) {
      const error = new Error('slug_taken');
      error.name = 'UniqueConstraintError';
      throw error;
    }

    const now = new Date();
    const album: AlbumRecord = {
      id: randomUUID(),
      slug: input.slug,
      status: 'DRAFT',
      title: input.title ?? null,
      locale: input.locale,
      themeKey: input.themeKey,
      settings: clone(input.settings ?? {}),
      contentHash: null,
      editTokenHash: input.editTokenHash,
      editTokenLookup: input.editTokenLookup,
      publicTokenHash: null,
      publicTokenLookup: null,
      publicTokenExpiresAt: null,
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
      expiresAt: null,
      deletedAt: null,
    };
    this.albums.set(album.id, album);
    return clone(album);
  }

  async findAlbumById(id: string): Promise<AlbumRecord | null> {
    const album = this.albums.get(id);
    return album ? clone(album) : null;
  }

  async findAlbumBySlug(slug: string): Promise<AlbumRecord | null> {
    const album = [...this.albums.values()].find((item) => item.slug === slug);
    return album ? clone(album) : null;
  }

  async findAlbumByEditLookup(lookup: string): Promise<AlbumRecord | null> {
    const album = [...this.albums.values()].find((item) => item.editTokenLookup === lookup);
    return album ? clone(album) : null;
  }

  async findAlbumByPublicLookup(lookup: string): Promise<AlbumRecord | null> {
    const album = [...this.albums.values()].find((item) => item.publicTokenLookup === lookup);
    return album ? clone(album) : null;
  }

  async updateAlbum(id: string, patch: UpdateAlbumPatch): Promise<AlbumRecord> {
    const album = this.albums.get(id);
    if (!album) throw new Error('album_not_found');
    const next: AlbumRecord = { ...album, ...clone(patch), updatedAt: new Date() };
    this.albums.set(id, next);
    return clone(next);
  }

  async softDeleteAlbum(id: string, at: Date): Promise<void> {
    const album = this.albums.get(id);
    if (!album) return;
    this.albums.set(id, {
      ...album,
      status: 'DELETED',
      deletedAt: at,
      updatedAt: at,
      publicTokenHash: null,
      publicTokenLookup: null,
      publicTokenExpiresAt: null,
      publishedAt: null,
    });
  }

  async createPerson(input: CreatePersonInput): Promise<PersonRecord> {
    const person: PersonRecord = {
      id: randomUUID(),
      albumId: input.albumId,
      role: input.role,
      name: input.name,
      relation: input.relation ?? null,
      order: input.order,
      createdAt: new Date(),
    };
    this.people.set(person.id, person);
    return clone(person);
  }

  async listPeople(albumId: string): Promise<PersonRecord[]> {
    return [...this.people.values()]
      .filter((person) => person.albumId === albumId)
      .sort((a, b) => a.order - b.order)
      .map(clone);
  }

  async updatePerson(
    albumId: string,
    personId: string,
    patch: UpdatePersonPatch,
  ): Promise<PersonRecord | null> {
    const person = this.people.get(personId);
    if (!person || person.albumId !== albumId) return null;
    const next = { ...person, ...clone(patch) };
    this.people.set(personId, next);
    return clone(next);
  }

  async deletePerson(albumId: string, personId: string): Promise<boolean> {
    const person = this.people.get(personId);
    if (!person || person.albumId !== albumId) return false;
    return this.people.delete(personId);
  }

  async createSpread(input: CreateSpreadInput): Promise<SpreadRecord> {
    const spread: SpreadRecord = {
      id: randomUUID(),
      albumId: input.albumId,
      chapterId: input.chapterId ?? null,
      layoutId: input.layoutId,
      order: input.order,
      locked: input.locked ?? false,
      data: clone(input.data),
      printData: input.printData ? clone(input.printData) : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.spreads.set(spread.id, spread);
    return clone(spread);
  }

  async updateSpread(
    albumId: string,
    spreadId: string,
    patch: UpdateSpreadPatch,
  ): Promise<SpreadRecord | null> {
    const spread = this.spreads.get(spreadId);
    if (!spread || spread.albumId !== albumId) return null;
    const next: SpreadRecord = {
      ...spread,
      ...clone(patch),
      updatedAt: new Date(),
    };
    this.spreads.set(spreadId, next);
    return clone(next);
  }

  async deleteSpread(albumId: string, spreadId: string): Promise<boolean> {
    const spread = this.spreads.get(spreadId);
    if (!spread || spread.albumId !== albumId) return false;
    return this.spreads.delete(spreadId);
  }

  async listSpreads(albumId: string): Promise<SpreadRecord[]> {
    return [...this.spreads.values()]
      .filter((spread) => spread.albumId === albumId)
      .sort((a, b) => a.order - b.order)
      .map(clone);
  }

  async reorderSpreads(albumId: string, ids: string[]): Promise<void> {
    ids.forEach((id, index) => {
      const spread = this.spreads.get(id);
      if (spread && spread.albumId === albumId) {
        this.spreads.set(id, { ...spread, order: index, updatedAt: new Date() });
      }
    });
  }

  async createLetter(input: CreateLetterInput): Promise<LetterRecord> {
    const letter: LetterRecord = {
      id: randomUUID(),
      albumId: input.albumId,
      spreadId: input.spreadId ?? null,
      kind: input.kind,
      title: input.title ?? null,
      body: input.body,
      aiAssisted: input.aiAssisted ?? false,
      order: input.order,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.letters.set(letter.id, letter);
    return clone(letter);
  }

  async listLetters(albumId: string): Promise<LetterRecord[]> {
    return [...this.letters.values()]
      .filter((letter) => letter.albumId === albumId)
      .sort((a, b) => a.order - b.order)
      .map(clone);
  }

  async updateLetter(
    albumId: string,
    letterId: string,
    patch: UpdateLetterPatch,
  ): Promise<LetterRecord | null> {
    const letter = this.letters.get(letterId);
    if (!letter || letter.albumId !== albumId) return null;
    const next: LetterRecord = {
      ...letter,
      ...clone(patch),
      updatedAt: new Date(),
    };
    this.letters.set(letterId, next);
    return clone(next);
  }

  async deleteLetter(albumId: string, letterId: string): Promise<boolean> {
    const letter = this.letters.get(letterId);
    if (!letter || letter.albumId !== albumId) return false;
    return this.letters.delete(letterId);
  }

  async findDraftByHash(cookieHash: string): Promise<DraftRecord | null> {
    const draft = [...this.drafts.values()].find((item) => item.cookieHash === cookieHash);
    return draft ? clone(draft) : null;
  }

  async createDraft(input: CreateDraftInput): Promise<DraftRecord> {
    const now = new Date();
    const draft: DraftRecord = {
      id: randomUUID(),
      albumId: null,
      cookieHash: input.cookieHash,
      payload: clone(input.payload),
      revision: 0,
      createdAt: now,
      updatedAt: now,
      expiresAt: input.expiresAt,
    };
    this.drafts.set(draft.id, draft);
    return clone(draft);
  }

  async updateDraft(id: string, patch: UpdateDraftPatch): Promise<DraftRecord> {
    const draft = this.drafts.get(id);
    if (!draft) throw new Error('draft_not_found');
    const next: DraftRecord = {
      ...draft,
      payload: clone(patch.payload),
      revision: patch.revision,
      expiresAt: patch.expiresAt,
      albumId: patch.albumId === undefined ? draft.albumId : patch.albumId,
      updatedAt: new Date(),
    };
    this.drafts.set(id, next);
    return clone(next);
  }

  async attachDraft(id: string, albumId: string): Promise<void> {
    const draft = this.drafts.get(id);
    if (!draft) return;
    this.drafts.set(id, { ...draft, albumId, updatedAt: new Date() });
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    this.audits.push({
      ...clone(entry),
      id: randomUUID(),
      albumId: entry.albumId ?? null,
      createdAt: new Date(),
    });
  }

  async createAsset(input: CreateAssetInput): Promise<AssetRecord> {
    const now = new Date();
    const asset: AssetRecord = {
      id: randomUUID(),
      albumId: input.albumId,
      kind: input.kind,
      status: 'PENDING',
      bucket: input.bucket,
      storageKey: input.storageKey,
      originalName: input.originalName ?? null,
      mime: input.mime,
      bytes: input.bytes,
      width: null,
      height: null,
      durationMs: null,
      blurhash: null,
      phash: null,
      checksum: null,
      waveform: null,
      attempts: 0,
      error: null,
      processedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.assets.set(asset.id, asset);
    return clone(asset);
  }

  async findAsset(id: string): Promise<AssetRecord | null> {
    const asset = this.assets.get(id);
    return asset ? clone(asset) : null;
  }

  async updateAsset(id: string, patch: UpdateAssetPatch): Promise<AssetRecord> {
    const asset = this.assets.get(id);
    if (!asset) throw new Error('asset_not_found');
    const next: AssetRecord = {
      ...asset,
      ...clone(patch),
      updatedAt: new Date(),
    };
    this.assets.set(id, next);
    return clone(next);
  }

  async listAssets(albumId: string): Promise<AssetRecord[]> {
    return [...this.assets.values()]
      .filter((asset) => asset.albumId === albumId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map(clone);
  }

  async countAssets(albumId: string, kind: 'IMAGE' | 'AUDIO'): Promise<number> {
    return [...this.assets.values()].filter(
      (asset) => asset.albumId === albumId && asset.kind === kind,
    ).length;
  }

  async upsertVariant(input: UpsertAssetVariantInput): Promise<AssetVariantRecord> {
    const existing = [...this.variants.values()].find(
      (variant) =>
        variant.assetId === input.assetId &&
        variant.label === input.label &&
        variant.format === input.format,
    );

    const variant: AssetVariantRecord = {
      id: existing?.id ?? randomUUID(),
      assetId: input.assetId,
      label: input.label,
      format: input.format,
      width: input.width ?? null,
      height: input.height ?? null,
      storageKey: input.storageKey,
      bytes: input.bytes,
      createdAt: existing?.createdAt ?? new Date(),
    };

    this.variants.set(variant.id, variant);
    return clone(variant);
  }

  async listVariants(assetId: string): Promise<AssetVariantRecord[]> {
    return [...this.variants.values()]
      .filter((variant) => variant.assetId === assetId)
      .sort((a, b) => a.label.localeCompare(b.label) || a.format.localeCompare(b.format))
      .map(clone);
  }

  async createMusicTrack(input: CreateMusicTrackInput): Promise<MusicTrackRecord> {
    const track: MusicTrackRecord = {
      id: randomUUID(),
      title: input.title,
      artist: input.artist,
      license: input.license,
      licenseUrl: input.licenseUrl ?? null,
      audioKey: input.audioKey,
      durationMs: input.durationMs,
      active: input.active ?? true,
      createdAt: new Date(),
    };
    this.musicTracks.set(track.id, track);
    return clone(track);
  }

  async listMusicTracks(options: { activeOnly?: boolean } = {}): Promise<MusicTrackRecord[]> {
    return [...this.musicTracks.values()]
      .filter((track) => !options.activeOnly || track.active)
      .sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.title.localeCompare(b.title),
      )
      .map(clone);
  }

  async findMusicTrack(id: string): Promise<MusicTrackRecord | null> {
    const track = this.musicTracks.get(id);
    return track ? clone(track) : null;
  }

  async createAlbumTrack(input: CreateAlbumTrackInput): Promise<AlbumTrackRecord> {
    const now = new Date();
    const track: AlbumTrackRecord = {
      id: randomUUID(),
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
      createdAt: now,
      updatedAt: now,
    };
    this.albumTracks.set(track.id, track);
    return clone(track);
  }

  async listAlbumTracks(albumId: string): Promise<AlbumTrackRecord[]> {
    return [...this.albumTracks.values()]
      .filter((track) => track.albumId === albumId)
      .sort((a, b) => a.order - b.order)
      .map(clone);
  }

  async findAlbumTrack(albumId: string, albumTrackId: string): Promise<AlbumTrackRecord | null> {
    const track = this.albumTracks.get(albumTrackId);
    if (!track || track.albumId !== albumId) return null;
    return clone(track);
  }

  async updateAlbumTrack(
    albumId: string,
    albumTrackId: string,
    patch: UpdateAlbumTrackPatch,
  ): Promise<AlbumTrackRecord | null> {
    const track = this.albumTracks.get(albumTrackId);
    if (!track || track.albumId !== albumId) return null;
    const next: AlbumTrackRecord = {
      ...track,
      ...clone(patch),
      updatedAt: new Date(),
    };
    this.albumTracks.set(albumTrackId, next);
    return clone(next);
  }

  async deleteAlbumTrack(albumId: string, albumTrackId: string): Promise<boolean> {
    const track = this.albumTracks.get(albumTrackId);
    if (!track || track.albumId !== albumId) return false;
    return this.albumTracks.delete(albumTrackId);
  }

  async reorderAlbumTracks(albumId: string, ids: string[]): Promise<void> {
    const tracks = [...this.albumTracks.values()].filter((track) => track.albumId === albumId);
    const byId = new Map(tracks.map((track) => [track.id, track]));

    for (const [index, id] of ids.entries()) {
      const track = byId.get(id);
      if (track) this.albumTracks.set(id, { ...track, order: index, updatedAt: new Date() });
    }
  }

  async createLlmUsage(input: CreateLlmUsageInput): Promise<LlmUsageRecord> {
    const usage: LlmUsageRecord = {
      id: randomUUID(),
      albumId: input.albumId,
      provider: input.provider,
      model: input.model,
      inputTokens: input.inputTokens,
      outputTokens: input.outputTokens,
      costMicros: input.costMicros,
      contextHash: input.contextHash,
      createdAt: input.createdAt ?? new Date(),
    };
    this.llmUsage.push(usage);
    return clone(usage);
  }

  async countLlmUsageSince(albumId: string, since: Date): Promise<number> {
    return this.llmUsage.filter(
      (usage) => usage.albumId === albumId && usage.createdAt.getTime() >= since.getTime(),
    ).length;
  }

  async createReport(input: CreateReportInput): Promise<ReportRecord> {
    const report: ReportRecord = {
      id: randomUUID(),
      albumId: input.albumId,
      reason: input.reason,
      details: input.details ?? null,
      status: 'OPEN',
      resolutionNote: null,
      createdAt: new Date(),
      resolvedAt: null,
    };
    this.reports.set(report.id, report);
    return clone(report);
  }

  async findReport(albumId: string, reportId: string): Promise<ReportRecord | null> {
    const report = this.reports.get(reportId);
    if (!report || report.albumId !== albumId) return null;
    return clone(report);
  }

  async listReports(
    albumId: string,
    options: { status?: ReportRecord['status'] } = {},
  ): Promise<ReportRecord[]> {
    return [...this.reports.values()]
      .filter(
        (report) =>
          report.albumId === albumId && (!options.status || report.status === options.status),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map(clone);
  }

  async updateReport(
    albumId: string,
    reportId: string,
    patch: UpdateReportPatch,
  ): Promise<ReportRecord | null> {
    const report = this.reports.get(reportId);
    if (!report || report.albumId !== albumId) return null;
    const next: ReportRecord = { ...report, ...clone(patch) };
    this.reports.set(reportId, next);
    return clone(next);
  }

  async listAudit(
    options: { albumId?: string | null; limit?: number } = {},
  ): Promise<AuditRecord[]> {
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
    return this.audits
      .filter((entry) => options.albumId === undefined || entry.albumId === options.albumId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map(clone);
  }

  async listRetentionCandidates(before: Date): Promise<AlbumRecord[]> {
    return [...this.albums.values()]
      .filter(
        (album) =>
          album.status === 'DELETED' &&
          album.deletedAt !== null &&
          album.deletedAt.getTime() <= before.getTime(),
      )
      .sort((a, b) => (a.deletedAt?.getTime() ?? 0) - (b.deletedAt?.getTime() ?? 0))
      .map(clone);
  }

  async purgeAlbum(albumId: string): Promise<void> {
    const assetIds = [...this.assets.values()]
      .filter((asset) => asset.albumId === albumId)
      .map((asset) => asset.id);

    for (const assetId of assetIds) {
      for (const [variantId, variant] of this.variants) {
        if (variant.assetId === assetId) this.variants.delete(variantId);
      }
      this.assets.delete(assetId);
    }

    for (const [id, person] of this.people) if (person.albumId === albumId) this.people.delete(id);
    for (const [id, spread] of this.spreads)
      if (spread.albumId === albumId) this.spreads.delete(id);
    for (const [id, letter] of this.letters)
      if (letter.albumId === albumId) this.letters.delete(id);
    for (const [id, draft] of this.drafts) if (draft.albumId === albumId) this.drafts.delete(id);
    for (const [id, track] of this.albumTracks)
      if (track.albumId === albumId) this.albumTracks.delete(id);
    for (const [id, report] of this.reports)
      if (report.albumId === albumId) this.reports.delete(id);

    this.albums.delete(albumId);

    for (const [index, entry] of this.audits.entries()) {
      if (entry.albumId === albumId) {
        this.audits[index] = { ...entry, albumId: null };
      }
    }
  }

  async listAbandonedAssets(before: Date): Promise<AssetRecord[]> {
    return [...this.assets.values()]
      .filter(
        (asset) =>
          asset.createdAt.getTime() < before.getTime() &&
          (asset.albumId === null || asset.status !== 'READY'),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map(clone);
  }

  async purgeAsset(assetId: string): Promise<void> {
    for (const [variantId, variant] of this.variants) {
      if (variant.assetId === assetId) this.variants.delete(variantId);
    }
    this.assets.delete(assetId);
  }

  async countExpiredDrafts(before: Date): Promise<number> {
    return [...this.drafts.values()].filter((draft) => draft.expiresAt.getTime() < before.getTime())
      .length;
  }

  async deleteExpiredDrafts(before: Date): Promise<number> {
    let deleted = 0;
    for (const [id, draft] of this.drafts) {
      if (draft.expiresAt.getTime() < before.getTime()) {
        this.drafts.delete(id);
        deleted += 1;
      }
    }
    return deleted;
  }

  async countResolvedReportsBefore(before: Date): Promise<number> {
    return [...this.reports.values()].filter(
      (report) =>
        report.createdAt.getTime() < before.getTime() &&
        (report.status === 'ACTIONED' || report.status === 'DISMISSED'),
    ).length;
  }

  async deleteResolvedReportsBefore(before: Date): Promise<number> {
    let deleted = 0;
    for (const [id, report] of this.reports) {
      if (
        report.createdAt.getTime() < before.getTime() &&
        (report.status === 'ACTIONED' || report.status === 'DISMISSED')
      ) {
        this.reports.delete(id);
        deleted += 1;
      }
    }
    return deleted;
  }

  async trustStats(): Promise<TrustStats> {
    const albums: TrustStats['albums'] = {
      DRAFT: 0,
      PUBLISHED: 0,
      UNPUBLISHED: 0,
      DELETED: 0,
    };
    for (const album of this.albums.values()) albums[album.status] += 1;

    const reports: TrustStats['reports'] = {
      OPEN: 0,
      REVIEWING: 0,
      ACTIONED: 0,
      DISMISSED: 0,
    };
    for (const report of this.reports.values()) reports[report.status] += 1;

    return { albums, reports, auditEntries: this.audits.length };
  }
}
