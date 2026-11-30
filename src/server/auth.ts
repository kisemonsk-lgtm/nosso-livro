import { NotFoundError } from './errors';
import type { AlbumRecord } from './domain';
import type { Store } from './store';
import { constantTimeEqual, dummyVerify, lookupHash, verifyTokenHash } from './tokens';

/**
 * Autenticação de edição. Qualquer falha — álbum inexistente, apagado, token
 * vazio, lookup errado, hash errado — devolve o mesmo NotFound e paga o custo
 * de uma verificação argon2 descartável.
 */
export async function authenticateEdit(
  store: Store,
  albumId: string,
  token: string | null,
  secret: string,
): Promise<AlbumRecord> {
  const album = await store.findAlbumById(albumId);

  if (!album || album.deletedAt || album.status === 'DELETED') {
    await dummyVerify(token ?? '');
    throw new NotFoundError();
  }

  const lookup = lookupHash(token ?? '', secret);

  if (!album.editTokenLookup || !constantTimeEqual(album.editTokenLookup, lookup)) {
    await dummyVerify(token ?? '');
    throw new NotFoundError();
  }

  if (!(await verifyTokenHash(album.editTokenHash, token ?? ''))) {
    await dummyVerify(token ?? '');
    throw new NotFoundError();
  }

  return album;
}

/**
 * Resolve um link público. Publicado, não apagado, não expirado e com hash
 * válido — ou 404 idêntico.
 */
export async function resolvePublicAlbum(
  store: Store,
  token: string | null,
  secret: string,
  now: Date,
): Promise<AlbumRecord> {
  const value = token ?? '';
  const lookup = lookupHash(value, secret);
  const album = await store.findAlbumByPublicLookup(lookup);

  if (
    !album ||
    album.status !== 'PUBLISHED' ||
    album.deletedAt ||
    !album.publicTokenHash ||
    (album.publicTokenExpiresAt !== null && album.publicTokenExpiresAt <= now) ||
    (album.expiresAt !== null && album.expiresAt <= now)
  ) {
    await dummyVerify(value);
    throw new NotFoundError();
  }

  if (!(await verifyTokenHash(album.publicTokenHash, value))) {
    await dummyVerify(value);
    throw new NotFoundError();
  }

  return album;
}
