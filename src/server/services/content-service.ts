import { authenticateEdit } from '../auth';
import type { AlbumRecord, LetterRecord, PersonRecord, SpreadRecord } from '../domain';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import type {
  LetterCreateInput,
  LetterUpdateInput,
  PersonCreateInput,
  PersonUpdateInput,
  SpreadCreateInput,
  SpreadUpdateInput,
} from '../schemas';
import type { Store } from '../store';

export interface ContentServiceDeps {
  store: Store;
  secret: string;
}

/**
 * Pessoas, spreads e cartas sempre passam pela autenticação do álbum.
 * Nenhum id de filho é aceito sem o par albumId + editToken.
 */
export class ContentService {
  private readonly store: Store;
  private readonly secret: string;

  constructor(deps: ContentServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
  }

  private auth(albumId: string, token: string | null): Promise<AlbumRecord> {
    return authenticateEdit(this.store, albumId, token, this.secret);
  }

  private audit(albumId: string, action: string, entityType: string, entityId: string) {
    return this.store.appendAudit({
      actorType: 'CREATOR',
      albumId,
      action,
      entityType,
      entityId,
    });
  }

  async addPerson(
    albumId: string,
    token: string | null,
    input: PersonCreateInput,
  ): Promise<PersonRecord> {
    const album = await this.auth(albumId, token);
    const people = await this.store.listPeople(album.id);
    const order = input.order ?? (people.at(-1)?.order ?? -1) + 1;

    const person = await this.store.createPerson({
      albumId: album.id,
      role: input.role,
      name: input.name,
      relation: input.relation ?? null,
      order,
    });

    await this.audit(album.id, 'person.create', 'Person', person.id);
    return person;
  }

  async updatePerson(
    albumId: string,
    personId: string,
    token: string | null,
    patch: PersonUpdateInput,
  ): Promise<PersonRecord> {
    const album = await this.auth(albumId, token);
    const person = await this.store.updatePerson(album.id, personId, patch);
    if (!person) throw new NotFoundError();

    await this.audit(album.id, 'person.update', 'Person', person.id);
    return person;
  }

  async removePerson(albumId: string, personId: string, token: string | null): Promise<void> {
    const album = await this.auth(albumId, token);
    const removed = await this.store.deletePerson(album.id, personId);
    if (!removed) throw new NotFoundError();

    await this.audit(album.id, 'person.delete', 'Person', personId);
  }

  async addSpread(
    albumId: string,
    token: string | null,
    input: SpreadCreateInput,
  ): Promise<SpreadRecord> {
    const album = await this.auth(albumId, token);
    const spreads = await this.store.listSpreads(album.id);
    const order = input.order ?? (spreads.at(-1)?.order ?? -1) + 1;

    if (input.order !== undefined && spreads.some((spread) => spread.order === order)) {
      throw new ConflictError('order_taken', 'Já existe um spread nessa posição.');
    }

    const spread = await this.store.createSpread({
      albumId: album.id,
      chapterId: input.chapterId ?? null,
      layoutId: input.layoutId,
      order,
      locked: input.locked ?? false,
      data: input.data,
      printData: input.printData ?? null,
    });

    await this.audit(album.id, 'spread.create', 'Spread', spread.id);
    return spread;
  }

  async updateSpread(
    albumId: string,
    spreadId: string,
    token: string | null,
    patch: SpreadUpdateInput,
  ): Promise<SpreadRecord> {
    const album = await this.auth(albumId, token);

    if (patch.order !== undefined) {
      const spreads = await this.store.listSpreads(album.id);
      const collision = spreads.some(
        (spread) => spread.id !== spreadId && spread.order === patch.order,
      );
      if (collision) throw new ConflictError('order_taken', 'Já existe um spread nessa posição.');
    }

    const spread = await this.store.updateSpread(album.id, spreadId, patch);
    if (!spread) throw new NotFoundError();

    await this.audit(album.id, 'spread.update', 'Spread', spread.id);
    return spread;
  }

  async removeSpread(albumId: string, spreadId: string, token: string | null): Promise<void> {
    const album = await this.auth(albumId, token);
    const removed = await this.store.deleteSpread(album.id, spreadId);
    if (!removed) throw new NotFoundError();

    await this.audit(album.id, 'spread.delete', 'Spread', spreadId);
  }

  async reorderSpreads(albumId: string, token: string | null, ids: string[]): Promise<void> {
    const album = await this.auth(albumId, token);
    const spreads = await this.store.listSpreads(album.id);

    const current = new Set(spreads.map((spread) => spread.id));
    const incoming = new Set(ids);

    if (current.size !== incoming.size || [...current].some((id) => !incoming.has(id))) {
      throw new ValidationError({
        ids: 'A lista precisa conter exatamente os spreads deste álbum.',
      });
    }

    await this.store.reorderSpreads(album.id, ids);
    await this.audit(album.id, 'spread.reorder', 'Album', album.id);
  }

  async addLetter(
    albumId: string,
    token: string | null,
    input: LetterCreateInput,
  ): Promise<LetterRecord> {
    const album = await this.auth(albumId, token);

    if (input.spreadId) {
      const spreads = await this.store.listSpreads(album.id);
      if (!spreads.some((spread) => spread.id === input.spreadId)) {
        throw new ValidationError({ spreadId: 'Spread não pertence a este álbum.' });
      }
    }

    const letters = await this.store.listLetters(album.id);
    const order = input.order ?? (letters.at(-1)?.order ?? -1) + 1;

    const letter = await this.store.createLetter({
      albumId: album.id,
      spreadId: input.spreadId ?? null,
      kind: input.kind,
      title: input.title ?? null,
      body: input.body,
      aiAssisted: input.aiAssisted ?? false,
      order,
    });

    await this.audit(album.id, 'letter.create', 'Letter', letter.id);
    return letter;
  }

  async updateLetter(
    albumId: string,
    letterId: string,
    token: string | null,
    patch: LetterUpdateInput,
  ): Promise<LetterRecord> {
    const album = await this.auth(albumId, token);
    const letter = await this.store.updateLetter(album.id, letterId, patch);
    if (!letter) throw new NotFoundError();

    await this.audit(album.id, 'letter.update', 'Letter', letter.id);
    return letter;
  }

  async removeLetter(albumId: string, letterId: string, token: string | null): Promise<void> {
    const album = await this.auth(albumId, token);
    const removed = await this.store.deleteLetter(album.id, letterId);
    if (!removed) throw new NotFoundError();

    await this.audit(album.id, 'letter.delete', 'Letter', letterId);
  }
}
