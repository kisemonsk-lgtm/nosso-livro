import { authenticateEdit, resolvePublicAlbum } from '../auth';
import type { AlbumRecord, AlbumStatus, LetterKind, PersonRole } from '../domain';
import type { Store } from '../store';
import type { BookService, BookView } from './book-service';

export interface PublicationServiceDeps {
  store: Store;
  secret: string;
  book: BookService;
  now?: () => Date;
}

export interface PublicationAlbumView {
  slug: string;
  title: string | null;
  locale: string;
  themeKey: string;
  publishedAt: string | null;
  expiresAt: string | null;
}

export interface PublicationPersonView {
  name: string;
  role: PersonRole;
  relation: string | null;
  order: number;
}

export interface PublicationLetterView {
  id: string;
  kind: LetterKind;
  title: string | null;
  body: string;
  aiAssisted: boolean;
  order: number;
}

export interface PublicationAiView {
  letters: number;
  notice: string | null;
}

export interface PublicationView {
  album: PublicationAlbumView;
  book: BookView;
  people: PublicationPersonView[];
  letters: PublicationLetterView[];
  aiAssisted: PublicationAiView;
}

export interface PublicationStatus {
  albumId: string;
  status: AlbumStatus;
  hasActiveLink: boolean;
  publishedAt: string | null;
  expiresAt: string | null;
  storedSpreads: number;
  people: number;
  letters: number;
  aiAssistedLetters: number;
  bookReady: boolean;
}

export const AI_ASSISTED_NOTICE =
  'Alguns textos deste livro foram escritos com assistência de inteligência artificial e revisados pelo criador.';

function albumView(album: AlbumRecord): PublicationAlbumView {
  return {
    slug: album.slug,
    title: album.title,
    locale: album.locale,
    themeKey: album.themeKey,
    publishedAt: album.publishedAt?.toISOString() ?? null,
    expiresAt: album.publicTokenExpiresAt?.toISOString() ?? null,
  };
}

/**
 * Leitura pública de um álbum publicado. Resolve o token, monta o livro com
 * mídia assinada e expõe apenas o que pode ser visto por quem recebeu o link:
 * sem editToken, sem settings internos e sem ids de token.
 */
export class PublicationService {
  private readonly store: Store;
  private readonly secret: string;
  private readonly book: BookService;
  private readonly now: () => Date;

  constructor(deps: PublicationServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
    this.book = deps.book;
    this.now = deps.now ?? (() => new Date());
  }

  async getByToken(token: string | null): Promise<PublicationView> {
    const album = await resolvePublicAlbum(this.store, token, this.secret, this.now());
    const [book, people, letters] = await Promise.all([
      this.book.publicView(album),
      this.store.listPeople(album.id),
      this.store.listLetters(album.id),
    ]);

    const assisted = letters.filter((letter) => letter.aiAssisted).length;

    return {
      album: albumView(album),
      book,
      people: people.map((person) => ({
        name: person.name,
        role: person.role,
        relation: person.relation,
        order: person.order,
      })),
      letters: letters.map((letter) => ({
        id: letter.id,
        kind: letter.kind,
        title: letter.title,
        body: letter.body,
        aiAssisted: letter.aiAssisted,
        order: letter.order,
      })),
      aiAssisted: {
        letters: assisted,
        notice: assisted > 0 ? AI_ASSISTED_NOTICE : null,
      },
    };
  }

  /** Resolve só o cabeçalho público, sem montar livro nem assinar mídia. */
  async albumByToken(token: string | null): Promise<PublicationAlbumView> {
    const album = await resolvePublicAlbum(this.store, token, this.secret, this.now());
    return albumView(album);
  }

  async status(albumId: string, token: string | null): Promise<PublicationStatus> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    const [spreads, people, letters] = await Promise.all([
      this.store.listSpreads(album.id),
      this.store.listPeople(album.id),
      this.store.listLetters(album.id),
    ]);
    const now = this.now();
    const hasActiveLink =
      album.status === 'PUBLISHED' &&
      album.publicTokenHash !== null &&
      (album.publicTokenExpiresAt === null || album.publicTokenExpiresAt > now);

    return {
      albumId: album.id,
      status: album.status,
      hasActiveLink,
      publishedAt: album.publishedAt?.toISOString() ?? null,
      expiresAt: album.publicTokenExpiresAt?.toISOString() ?? null,
      storedSpreads: spreads.length,
      people: people.length,
      letters: letters.length,
      aiAssistedLetters: letters.filter((letter) => letter.aiAssisted).length,
      bookReady: spreads.length > 0,
    };
  }
}
