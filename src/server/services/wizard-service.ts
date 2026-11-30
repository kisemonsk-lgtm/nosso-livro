import { authenticateEdit } from '../auth';
import type { AlbumRecord, AlbumStatus, LetterKind, PersonRole } from '../domain';
import { ConflictError } from '../errors';
import type { Store } from '../store';
import {
  buildWizardState,
  readWizardCompletion,
  wizardCounts,
  type WizardBookSnapshot,
  type WizardCounts,
  type WizardSnapshot,
  type WizardState,
} from '../wizard';

export interface WizardServiceDeps {
  store: Store;
  secret: string;
  now?: () => Date;
}

export interface WizardAlbumView {
  id: string;
  slug: string;
  status: AlbumStatus;
  title: string | null;
  themeKey: string;
  hasPublicToken: boolean;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface WizardPersonView {
  id: string;
  name: string;
  role: PersonRole;
  relation: string | null;
  order: number;
}

export interface WizardLetterView {
  id: string;
  kind: LetterKind;
  title: string | null;
  body: string;
  aiAssisted: boolean;
  order: number;
}

export interface WizardView {
  album: WizardAlbumView;
  state: WizardState;
  people: WizardPersonView[];
  letters: WizardLetterView[];
  counts: WizardCounts;
  book: WizardBookSnapshot;
  completedAt: string | null;
}

export interface WizardCompletionResult {
  wizard: WizardView;
  completedAt: string;
  alreadyCompleted: boolean;
}

function albumView(album: AlbumRecord): WizardAlbumView {
  return {
    id: album.id,
    slug: album.slug,
    status: album.status,
    title: album.title,
    themeKey: album.themeKey,
    hasPublicToken: Boolean(album.publicTokenHash),
    createdAt: album.createdAt.toISOString(),
    updatedAt: album.updatedAt.toISOString(),
    publishedAt: album.publishedAt?.toISOString() ?? null,
  };
}

/**
 * O wizard é uma leitura guiada do acervo, não um novo estado paralelo. Ele
 * autentica pelo editToken, monta o snapshot e devolve o próximo passo. A
 * conclusão grava apenas um marcador em `album.settings`, sem tabela nova.
 */
export class WizardService {
  private readonly store: Store;
  private readonly secret: string;
  private readonly now: () => Date;

  constructor(deps: WizardServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
    this.now = deps.now ?? (() => new Date());
  }

  private async snapshot(album: AlbumRecord): Promise<WizardSnapshot> {
    const [people, assets, letters, tracks, spreads] = await Promise.all([
      this.store.listPeople(album.id),
      this.store.listAssets(album.id),
      this.store.listLetters(album.id),
      this.store.listAlbumTracks(album.id),
      this.store.listSpreads(album.id),
    ]);

    return {
      album: {
        title: album.title,
        themeKey: album.themeKey,
        status: album.status,
        settings: album.settings,
      },
      people: people.map((person) => ({
        id: person.id,
        name: person.name,
        role: person.role,
        relation: person.relation,
        order: person.order,
      })),
      photos: assets
        .filter((asset) => asset.kind === 'IMAGE')
        .map((asset) => ({ id: asset.id, status: asset.status })),
      letters: letters.map((letter) => ({
        id: letter.id,
        kind: letter.kind,
        title: letter.title,
        body: letter.body,
        aiAssisted: letter.aiAssisted,
        order: letter.order,
      })),
      tracks: tracks.map((track) => ({ id: track.id })),
      book: {
        mode: spreads.length > 0 ? 'stored' : 'none',
        spreads: spreads.length,
      },
    };
  }

  private async viewFor(album: AlbumRecord): Promise<WizardView> {
    const snapshot = await this.snapshot(album);
    const state = buildWizardState(snapshot);
    const completion = readWizardCompletion(album.settings);

    return {
      album: albumView(album),
      state,
      people: snapshot.people.map((person) => ({
        id: person.id,
        name: person.name,
        role: person.role,
        relation: person.relation,
        order: person.order,
      })),
      letters: snapshot.letters.map((letter) => ({
        id: letter.id,
        kind: letter.kind,
        title: letter.title,
        body: letter.body,
        aiAssisted: letter.aiAssisted,
        order: letter.order,
      })),
      counts: wizardCounts(snapshot),
      book: snapshot.book,
      completedAt: completion.completedAt,
    };
  }

  async get(albumId: string, token: string | null): Promise<WizardView> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    return this.viewFor(album);
  }

  async complete(albumId: string, token: string | null): Promise<WizardCompletionResult> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    const current = await this.viewFor(album);

    if (!current.state.canComplete) {
      throw new ConflictError(
        'wizard_incomplete',
        'Ainda há passos pendentes antes de concluir a criação.',
        { blockers: current.state.blockers },
      );
    }

    const previous = readWizardCompletion(album.settings);
    const alreadyCompleted = previous.completedAt !== null;

    if (alreadyCompleted) {
      return {
        wizard: current,
        completedAt: previous.completedAt as string,
        alreadyCompleted: true,
      };
    }

    const completedAt = this.now().toISOString();
    const existingWizard =
      album.settings.wizard &&
      typeof album.settings.wizard === 'object' &&
      !Array.isArray(album.settings.wizard)
        ? (album.settings.wizard as Record<string, unknown>)
        : {};

    const updated = await this.store.updateAlbum(album.id, {
      settings: {
        ...album.settings,
        wizard: {
          ...existingWizard,
          completedAt,
          version: 1,
        },
      },
    });

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'wizard.complete',
      entityType: 'Album',
      entityId: album.id,
      metadata: {
        completedAt,
        alreadyCompleted: false,
        spreads: current.counts.spreads,
        photos: current.counts.photos.ready,
        letters: current.counts.letters,
        tracks: current.counts.tracks,
      },
    });

    return {
      wizard: await this.viewFor(updated),
      completedAt,
      alreadyCompleted: false,
    };
  }
}
