import { authenticateEdit } from '../auth';
import type { AlbumRecord, AssetVariantRecord } from '../domain';
import { chooseVariant } from '../media/variants';
import type { StorageAdapter } from '../media/storage';
import { buildRetrospective, type RetrospectiveView } from '../retrospective';
import type { Store } from '../store';

export interface RetrospectiveServiceDeps {
  store: Store;
  secret: string;
  storage: StorageAdapter;
  presignTtlSeconds: number;
  now?: () => Date;
}

/**
 * Retrospectiva derivada do acervo. Não cria tabela nem inventa memória: lê
 * fotos READY, cartas, faixas e pessoas, assina as miniaturas e devolve uma
 * linha do tempo determinística.
 */
export class RetrospectiveService {
  private readonly store: Store;
  private readonly secret: string;
  private readonly storage: StorageAdapter;
  private readonly ttl: number;
  private readonly now: () => Date;

  constructor(deps: RetrospectiveServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
    this.storage = deps.storage;
    this.ttl = deps.presignTtlSeconds;
    this.now = deps.now ?? (() => new Date());
  }

  async get(albumId: string, token: string | null): Promise<RetrospectiveView> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    const [assets, letters, tracks, people] = await Promise.all([
      this.store.listAssets(album.id),
      this.store.listLetters(album.id),
      this.store.listAlbumTracks(album.id),
      this.store.listPeople(album.id),
    ]);

    const view = buildRetrospective({
      album,
      photos: assets.filter((asset) => asset.kind === 'IMAGE' && asset.status === 'READY'),
      letters,
      tracks,
      people,
      now: this.now(),
    });

    return this.signPhotos(album, view);
  }

  private async signPhotos(
    album: AlbumRecord,
    view: RetrospectiveView,
  ): Promise<RetrospectiveView> {
    const photoIds = [
      ...new Set(
        view.entries.map((entry) => entry.photoId).filter((id): id is string => Boolean(id)),
      ),
    ];

    const variants = new Map<string, AssetVariantRecord[]>();
    await Promise.all(
      photoIds.map(async (id) => {
        variants.set(id, await this.store.listVariants(id));
      }),
    );

    let missing = 0;
    const entries = await Promise.all(
      view.entries.map(async (entry) => {
        if (!entry.photoId) return { ...entry, photoUrl: null };

        const variant = chooseVariant(variants.get(entry.photoId) ?? []);
        if (!variant) {
          missing += 1;
          return { ...entry, photoUrl: null };
        }

        try {
          const photoUrl = await this.storage.presignGet(variant.storageKey, this.ttl);
          return { ...entry, photoUrl };
        } catch {
          missing += 1;
          return { ...entry, photoUrl: null };
        }
      }),
    );

    const warnings = [...view.warnings];
    if (missing > 0 && !warnings.includes('missing_media')) warnings.push('missing_media');

    return {
      ...view,
      albumId: album.id,
      entries,
      warnings,
    };
  }
}
