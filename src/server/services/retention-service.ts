import { authenticateEdit } from '../auth';
import type { AlbumRecord, AssetRecord } from '../domain';
import { ValidationError } from '../errors';
import type { StorageAdapter } from '../media/storage';
import type { Store } from '../store';

export interface RetentionConfig {
  albumRetentionDays: number;
  abandonedAssetHours: number;
  draftRetentionDays: number;
  reportRetentionDays: number;
}

export interface RetentionServiceDeps extends RetentionConfig {
  store: Store;
  storage: Pick<StorageAdapter, 'delete'>;
  secret: string;
  now?: () => Date;
}

export interface RetentionAlbumCandidate {
  id: string;
  slug: string;
  title: string | null;
  deletedAt: string;
  assets: number;
  variants: number;
  clips: number;
  storageObjects: number;
}

export interface RetentionAssetCandidate {
  id: string;
  albumId: string | null;
  kind: AssetRecord['kind'];
  status: AssetRecord['status'];
  createdAt: string;
  storageObjects: number;
}

export interface RetentionPlan extends RetentionConfig {
  generatedAt: string;
  albumCutoff: string;
  assetCutoff: string;
  draftCutoff: string;
  reportCutoff: string;
  albums: RetentionAlbumCandidate[];
  assets: RetentionAssetCandidate[];
  expiredDrafts: number;
  resolvedReports: number;
  storageObjects: number;
}

export interface RetentionWarning {
  code: string;
  message: string;
}

export interface RetentionReport {
  plan: RetentionPlan;
  dryRun: boolean;
  purgedAlbums: number;
  purgedAssets: number;
  deletedDrafts: number;
  deletedReports: number;
  deletedObjects: number;
  warnings: RetentionWarning[];
}

export interface PurgeResult {
  albumId: string;
  slug: string;
  purgedAt: string;
  deletedObjects: number;
  warnings: RetentionWarning[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'erro desconhecido';
}

/**
 * Retenção e exclusão definitiva. O fluxo normal é marcar o álbum como
 * DELETED; depois de `albumRetentionDays`, esta rotina apaga banco e mídia.
 * Asset pendente/falho ou sem álbum é limpo antes, para não deixar lixo no
 * storage. Toda operação é idempotente e pode rodar em dry-run.
 */
export class RetentionService {
  private readonly store: Store;
  private readonly storage: Pick<StorageAdapter, 'delete'>;
  private readonly now: () => Date;
  private readonly secret: string;
  private readonly config: RetentionConfig;

  constructor(deps: RetentionServiceDeps) {
    this.store = deps.store;
    this.storage = deps.storage;
    this.now = deps.now ?? (() => new Date());
    this.secret = deps.secret;
    this.config = {
      albumRetentionDays: deps.albumRetentionDays,
      abandonedAssetHours: deps.abandonedAssetHours,
      draftRetentionDays: deps.draftRetentionDays,
      reportRetentionDays: deps.reportRetentionDays,
    };
  }

  private cutoffs(now: Date) {
    return {
      album: new Date(now.getTime() - this.config.albumRetentionDays * DAY_MS),
      asset: new Date(now.getTime() - this.config.abandonedAssetHours * HOUR_MS),
      draft: new Date(now.getTime() - this.config.draftRetentionDays * DAY_MS),
      report: new Date(now.getTime() - this.config.reportRetentionDays * DAY_MS),
    };
  }

  private async keysForAsset(asset: AssetRecord): Promise<string[]> {
    const keys = new Set<string>([asset.storageKey]);
    for (const variant of await this.store.listVariants(asset.id)) keys.add(variant.storageKey);
    return [...keys];
  }

  private async keysForAlbum(albumId: string): Promise<string[]> {
    const keys = new Set<string>();
    for (const asset of await this.store.listAssets(albumId)) {
      keys.add(asset.storageKey);
      for (const variant of await this.store.listVariants(asset.id)) keys.add(variant.storageKey);
    }
    for (const track of await this.store.listAlbumTracks(albumId)) {
      if (track.clipKey) keys.add(track.clipKey);
    }
    return [...keys];
  }

  private async deleteObjects(
    keys: string[],
  ): Promise<{ deleted: number; warnings: RetentionWarning[] }> {
    let deleted = 0;
    const warnings: RetentionWarning[] = [];

    for (const key of keys) {
      try {
        await this.storage.delete(key);
        deleted += 1;
      } catch (error) {
        warnings.push({
          code: 'storage_delete_failed',
          message: `Falha ao apagar ${key}: ${errorMessage(error)}`,
        });
      }
    }

    return { deleted, warnings };
  }

  async plan(): Promise<RetentionPlan> {
    const now = this.now();
    const cutoffs = this.cutoffs(now);
    const [albums, assets, expiredDrafts, resolvedReports] = await Promise.all([
      this.store.listRetentionCandidates(cutoffs.album),
      this.store.listAbandonedAssets(cutoffs.asset),
      this.store.countExpiredDrafts(cutoffs.draft),
      this.store.countResolvedReportsBefore(cutoffs.report),
    ]);

    const albumDetails: RetentionAlbumCandidate[] = [];
    for (const album of albums) {
      const albumAssets = await this.store.listAssets(album.id);
      const keys = new Set<string>();
      let variants = 0;
      for (const asset of albumAssets) {
        keys.add(asset.storageKey);
        for (const variant of await this.store.listVariants(asset.id)) {
          keys.add(variant.storageKey);
          variants += 1;
        }
      }
      const tracks = await this.store.listAlbumTracks(album.id);
      for (const track of tracks) if (track.clipKey) keys.add(track.clipKey);

      albumDetails.push({
        id: album.id,
        slug: album.slug,
        title: album.title,
        deletedAt: (album.deletedAt ?? now).toISOString(),
        assets: albumAssets.length,
        variants,
        clips: tracks.filter((track) => Boolean(track.clipKey)).length,
        storageObjects: keys.size,
      });
    }

    const assetDetails: RetentionAssetCandidate[] = [];
    for (const asset of assets) {
      const variants = await this.store.listVariants(asset.id);
      assetDetails.push({
        id: asset.id,
        albumId: asset.albumId,
        kind: asset.kind,
        status: asset.status,
        createdAt: asset.createdAt.toISOString(),
        storageObjects: 1 + variants.length,
      });
    }

    const storageObjects =
      albumDetails.reduce((total, album) => total + album.storageObjects, 0) +
      assetDetails.reduce((total, asset) => total + asset.storageObjects, 0);

    return {
      ...this.config,
      generatedAt: now.toISOString(),
      albumCutoff: cutoffs.album.toISOString(),
      assetCutoff: cutoffs.asset.toISOString(),
      draftCutoff: cutoffs.draft.toISOString(),
      reportCutoff: cutoffs.report.toISOString(),
      albums: albumDetails,
      assets: assetDetails,
      expiredDrafts,
      resolvedReports,
      storageObjects,
    };
  }

  async run(options: { dryRun?: boolean } = {}): Promise<RetentionReport> {
    const plan = await this.plan();
    const dryRun = options.dryRun ?? false;
    const warnings: RetentionWarning[] = [];
    let purgedAlbums = 0;
    let purgedAssets = 0;
    let deletedObjects = 0;

    if (dryRun) {
      return {
        plan,
        dryRun,
        purgedAlbums,
        purgedAssets,
        deletedDrafts: 0,
        deletedReports: 0,
        deletedObjects,
        warnings,
      };
    }

    for (const album of plan.albums) {
      try {
        const deletion = await this.deleteObjects(await this.keysForAlbum(album.id));
        warnings.push(...deletion.warnings);
        await this.store.purgeAlbum(album.id);
        await this.store.appendAudit({
          actorType: 'SYSTEM',
          albumId: null,
          action: 'album.purge',
          entityType: 'Album',
          entityId: album.id,
          metadata: {
            slug: album.slug,
            objects: deletion.deleted,
            storageWarnings: deletion.warnings.length,
          },
        });
        purgedAlbums += 1;
        deletedObjects += deletion.deleted;
      } catch (error) {
        warnings.push({
          code: 'album_purge_failed',
          message: `Falha ao apagar o álbum ${album.slug}: ${errorMessage(error)}`,
        });
      }
    }

    for (const asset of plan.assets) {
      try {
        const record = await this.store.findAsset(asset.id);
        if (!record) continue;
        const deletion = await this.deleteObjects(await this.keysForAsset(record));
        warnings.push(...deletion.warnings);
        await this.store.purgeAsset(asset.id);
        await this.store.appendAudit({
          actorType: 'SYSTEM',
          albumId: record.albumId,
          action: 'asset.purge',
          entityType: 'Asset',
          entityId: asset.id,
          metadata: {
            kind: record.kind,
            status: record.status,
            objects: deletion.deleted,
            storageWarnings: deletion.warnings.length,
          },
        });
        purgedAssets += 1;
        deletedObjects += deletion.deleted;
      } catch (error) {
        warnings.push({
          code: 'asset_purge_failed',
          message: `Falha ao apagar o asset ${asset.id}: ${errorMessage(error)}`,
        });
      }
    }

    const cutoffs = this.cutoffs(this.now());
    const deletedDrafts = await this.store.deleteExpiredDrafts(cutoffs.draft);
    const deletedReports = await this.store.deleteResolvedReportsBefore(cutoffs.report);

    await this.store.appendAudit({
      actorType: 'SYSTEM',
      albumId: null,
      action: 'retention.run',
      entityType: 'System',
      entityId: 'retention',
      metadata: {
        purgedAlbums,
        purgedAssets,
        deletedDrafts,
        deletedReports,
        deletedObjects,
        warnings: warnings.length,
      },
    });

    return {
      plan,
      dryRun,
      purgedAlbums,
      purgedAssets,
      deletedDrafts,
      deletedReports,
      deletedObjects,
      warnings,
    };
  }

  /**
   * Exclusão imediata pedida pelo criador. O slug digitado é a confirmação
   * contra clique acidental; a operação apaga banco e mídia de uma vez.
   */
  async purgeNow(
    albumId: string,
    token: string | null,
    confirmation: string,
  ): Promise<PurgeResult> {
    const album: AlbumRecord = await authenticateEdit(this.store, albumId, token, this.secret);

    if (confirmation.trim() !== album.slug) {
      throw new ValidationError({
        confirmSlug: `Digite exatamente o slug "${album.slug}" para confirmar a exclusão definitiva.`,
      });
    }

    const deletion = await this.deleteObjects(await this.keysForAlbum(album.id));
    await this.store.purgeAlbum(album.id);

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: null,
      action: 'album.purge',
      entityType: 'Album',
      entityId: album.id,
      metadata: {
        slug: album.slug,
        objects: deletion.deleted,
        storageWarnings: deletion.warnings.length,
      },
    });

    return {
      albumId: album.id,
      slug: album.slug,
      purgedAt: this.now().toISOString(),
      deletedObjects: deletion.deleted,
      warnings: deletion.warnings,
    };
  }
}
