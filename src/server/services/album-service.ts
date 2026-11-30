import { randomBytes } from 'node:crypto';
import type { AlbumRecord, PublicAlbum } from '../domain';
import { authenticateEdit, resolvePublicAlbum } from '../auth';
import { ConflictError, NotFoundError } from '../errors';
import type { AlbumCreateInput, AlbumUpdateInput } from '../schemas';
import type { Store } from '../store';
import { generateToken, hashToken, lookupHash } from '../tokens';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AlbumServiceDeps {
  store: Store;
  secret: string;
  publicUrl: string;
  publicTokenTtlDays: number;
  now?: () => Date;
}

export interface CreateAlbumResult {
  album: AlbumRecord;
  editToken: string;
}

export interface PublishResult {
  album: AlbumRecord;
  publicToken: string | null;
  publicUrl: string | null;
  alreadyPublished: boolean;
  rotated: boolean;
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return (
    (error as { code?: string }).code === 'P2002' ||
    (error as { name?: string }).name === 'UniqueConstraintError'
  );
}

export class AlbumService {
  private readonly store: Store;
  private readonly secret: string;
  private readonly publicUrl: string;
  private readonly ttlDays: number;
  private readonly now: () => Date;

  constructor(deps: AlbumServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
    this.publicUrl = deps.publicUrl.replace(/\/+$/, '');
    this.ttlDays = deps.publicTokenTtlDays;
    this.now = deps.now ?? (() => new Date());
  }

  async create(
    input: AlbumCreateInput,
    options: { draftCookieHash?: string | null } = {},
  ): Promise<CreateAlbumResult> {
    const editToken = generateToken('edit');
    const editTokenHash = await hashToken(editToken);
    const editTokenLookup = lookupHash(editToken, this.secret);

    let album: AlbumRecord | null = null;

    for (let attempt = 0; attempt < 6 && !album; attempt += 1) {
      const slug = randomBytes(6).toString('hex');
      if (await this.store.findAlbumBySlug(slug)) continue;

      try {
        album = await this.store.createAlbum({
          slug,
          title: input.title ?? null,
          locale: input.locale,
          themeKey: input.themeKey,
          settings: input.settings,
          editTokenHash,
          editTokenLookup,
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
    }

    if (!album) {
      throw new ConflictError('slug_exhausted', 'Não foi possível gerar um link. Tente de novo.');
    }

    if (options.draftCookieHash) {
      const draft = await this.store.findDraftByHash(options.draftCookieHash);
      if (draft) await this.store.attachDraft(draft.id, album.id);
    }

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'album.create',
      entityType: 'Album',
      entityId: album.id,
      metadata: { slug: album.slug },
    });

    return { album, editToken };
  }

  async getForEdit(albumId: string, token: string | null): Promise<AlbumRecord> {
    return authenticateEdit(this.store, albumId, token, this.secret);
  }

  async update(
    albumId: string,
    token: string | null,
    patch: AlbumUpdateInput,
  ): Promise<AlbumRecord> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    const updated = await this.store.updateAlbum(album.id, patch);

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'album.update',
      entityType: 'Album',
      entityId: album.id,
      metadata: { fields: Object.keys(patch) },
    });

    return updated;
  }

  async publish(
    albumId: string,
    token: string | null,
    options: { rotate?: boolean } = {},
  ): Promise<PublishResult> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    const now = this.now();

    const stillValid =
      album.status === 'PUBLISHED' &&
      album.publicTokenHash !== null &&
      (album.publicTokenExpiresAt === null || album.publicTokenExpiresAt > now);

    if (stillValid && !options.rotate) {
      return {
        album,
        publicToken: null,
        publicUrl: null,
        alreadyPublished: true,
        rotated: false,
      };
    }

    const publicToken = generateToken('public');
    const publicTokenHash = await hashToken(publicToken);
    const publicTokenLookup = lookupHash(publicToken, this.secret);
    const publicTokenExpiresAt = new Date(now.getTime() + this.ttlDays * DAY_MS);
    const publishedAt = stillValid ? (album.publishedAt ?? now) : now;

    const updated = await this.store.updateAlbum(album.id, {
      status: 'PUBLISHED',
      publicTokenHash,
      publicTokenLookup,
      publicTokenExpiresAt,
      publishedAt,
      deletedAt: null,
    });

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'album.publish',
      entityType: 'Album',
      entityId: album.id,
      metadata: {
        expiresAt: publicTokenExpiresAt.toISOString(),
        rotated: stillValid,
      },
    });

    return {
      album: updated,
      publicToken,
      publicUrl: `${this.publicUrl}/a/${publicToken}`,
      alreadyPublished: false,
      rotated: stillValid,
    };
  }

  async unpublish(albumId: string, token: string | null): Promise<AlbumRecord> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);

    const updated = await this.store.updateAlbum(album.id, {
      status: 'UNPUBLISHED',
      publicTokenHash: null,
      publicTokenLookup: null,
      publicTokenExpiresAt: null,
      publishedAt: null,
    });

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'album.unpublish',
      entityType: 'Album',
      entityId: album.id,
    });

    return updated;
  }

  async remove(albumId: string, token: string | null): Promise<void> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    await this.store.softDeleteAlbum(album.id, this.now());

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'album.delete',
      entityType: 'Album',
      entityId: album.id,
    });
  }

  async getPublic(token: string | null): Promise<PublicAlbum> {
    const album = await resolvePublicAlbum(this.store, token, this.secret, this.now());

    const [people, spreads, letters] = await Promise.all([
      this.store.listPeople(album.id),
      this.store.listSpreads(album.id),
      this.store.listLetters(album.id),
    ]);

    return {
      slug: album.slug,
      title: album.title,
      locale: album.locale,
      themeKey: album.themeKey,
      settings: album.settings,
      publishedAt: album.publishedAt?.toISOString() ?? null,
      expiresAt: album.publicTokenExpiresAt?.toISOString() ?? null,
      people: people.map((person) => ({
        name: person.name,
        role: person.role,
        relation: person.relation,
        order: person.order,
      })),
      spreads: spreads.map((spread) => ({
        id: spread.id,
        layoutId: spread.layoutId,
        order: spread.order,
        locked: spread.locked,
        data: spread.data,
      })),
      letters: letters.map((letter) => ({
        id: letter.id,
        kind: letter.kind,
        title: letter.title,
        body: letter.body,
        order: letter.order,
      })),
    };
  }

  async exists(albumId: string): Promise<boolean> {
    const album = await this.store.findAlbumById(albumId);
    return Boolean(album && !album.deletedAt);
  }

  async assertExists(albumId: string): Promise<void> {
    if (!(await this.exists(albumId))) throw new NotFoundError();
  }
}
