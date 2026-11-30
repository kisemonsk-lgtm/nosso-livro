import type { DraftRecord, JsonObject } from '../domain';
import { ConflictError, NotFoundError } from '../errors';
import type { DraftPutInput } from '../schemas';
import type { Store } from '../store';
import { generateCookieToken, lookupHash } from '../tokens';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface DraftServiceDeps {
  store: Store;
  secret: string;
  ttlDays: number;
  now?: () => Date;
}

export interface DraftView {
  draft: DraftRecord;
  cookieToken: string;
  isNew: boolean;
}

export class DraftService {
  private readonly store: Store;
  private readonly secret: string;
  private readonly ttlDays: number;
  private readonly now: () => Date;

  constructor(deps: DraftServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
    this.ttlDays = deps.ttlDays;
    this.now = deps.now ?? (() => new Date());
  }

  private expiry(): Date {
    return new Date(this.now().getTime() + this.ttlDays * DAY_MS);
  }

  async get(cookieToken: string | null): Promise<DraftView> {
    if (cookieToken) {
      const draft = await this.store.findDraftByHash(lookupHash(cookieToken, this.secret));
      if (draft && draft.expiresAt > this.now()) {
        return { draft, cookieToken, isNew: false };
      }
    }

    const freshToken = generateCookieToken();
    const draft = await this.store.createDraft({
      cookieHash: lookupHash(freshToken, this.secret),
      payload: {},
      expiresAt: this.expiry(),
    });

    return { draft, cookieToken: freshToken, isNew: true };
  }

  async put(cookieToken: string | null, input: DraftPutInput): Promise<DraftRecord> {
    if (!cookieToken) throw new NotFoundError();

    const draft = await this.store.findDraftByHash(lookupHash(cookieToken, this.secret));
    if (!draft || draft.expiresAt <= this.now()) throw new NotFoundError();

    if (draft.revision !== input.revision) {
      throw new ConflictError(
        'revision_mismatch',
        'O rascunho foi atualizado em outra aba. Recarregue antes de salvar.',
      );
    }

    return this.store.updateDraft(draft.id, {
      payload: input.payload,
      revision: draft.revision + 1,
      expiresAt: this.expiry(),
    });
  }

  async attachToAlbum(cookieToken: string | null, albumId: string): Promise<void> {
    if (!cookieToken) return;
    const draft = await this.store.findDraftByHash(lookupHash(cookieToken, this.secret));
    if (draft) await this.store.attachDraft(draft.id, albumId);
  }

  async find(cookieToken: string | null): Promise<DraftRecord | null> {
    if (!cookieToken) return null;
    return this.store.findDraftByHash(lookupHash(cookieToken, this.secret));
  }

  async replacePayload(
    cookieToken: string | null,
    payload: JsonObject,
    albumId: string,
  ): Promise<DraftRecord | null> {
    const draft = await this.find(cookieToken);
    if (!draft) return null;

    return this.store.updateDraft(draft.id, {
      payload,
      revision: draft.revision + 1,
      expiresAt: this.expiry(),
      albumId,
    });
  }
}
