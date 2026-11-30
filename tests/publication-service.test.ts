import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { AppError } from '@/server/errors';
import { MemoryStorage } from '@/server/media/storage';
import { BookService } from '@/server/services/book-service';
import { AI_ASSISTED_NOTICE, PublicationService } from '@/server/services/publication-service';
import { TEST_SECRET, createTestAlbum, makeHarness, type Harness } from './helpers';

async function capture(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
    throw new Error('esperava erro');
  } catch (error) {
    return error as AppError;
  }
}

function makePublication() {
  const harness = makeHarness();
  const storage = new MemoryStorage();
  const book = new BookService({
    store: harness.store,
    secret: TEST_SECRET,
    storage,
    presignTtlSeconds: 900,
  });
  const publications = new PublicationService({
    store: harness.store,
    secret: TEST_SECRET,
    book,
    now: () => harness.clock.current,
  });

  return { harness, storage, book, publications };
}

async function addPhoto(harness: Harness, albumId: string, name = 'foto.jpg') {
  const asset = await harness.store.createAsset({
    albumId,
    kind: 'IMAGE',
    bucket: 'livro',
    storageKey: `originals/${randomUUID()}`,
    originalName: name,
    mime: 'image/jpeg',
    bytes: 100,
  });

  await harness.store.updateAsset(asset.id, {
    status: 'READY',
    width: 1600,
    height: 1200,
    blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH',
    processedAt: new Date('2026-01-02'),
  });

  await harness.store.upsertVariant({
    assetId: asset.id,
    label: '1280',
    format: 'webp',
    width: 1280,
    height: null,
    storageKey: `variants/${asset.id}/1280.webp`,
    bytes: 10,
  });

  return asset;
}

async function addLetter(
  harness: Harness,
  albumId: string,
  input: { kind: 'LETTER' | 'QUOTE'; body: string; title?: string; aiAssisted?: boolean },
) {
  const letters = await harness.store.listLetters(albumId);
  return harness.store.createLetter({
    albumId,
    kind: input.kind,
    title: input.title ?? null,
    body: input.body,
    aiAssisted: input.aiAssisted,
    order: letters.length,
  });
}

describe('PublicationService', () => {
  it('monta a leitura pública com livro, pessoas, cartas e mídia assinada', async () => {
    const { harness, publications } = makePublication();
    const { albumId, editToken } = await createTestAlbum(harness, {
      title: 'Nosso começo',
    });

    await harness.store.createPerson({
      albumId,
      role: 'CREATOR',
      name: 'Ana',
      relation: 'mãe',
      order: 0,
    });
    await addPhoto(harness, albumId, 'praia.jpg');
    await addLetter(harness, albumId, {
      kind: 'LETTER',
      title: 'Para você',
      body: 'A casa era pequena, mas cabia tudo.',
      aiAssisted: true,
    });

    const published = await harness.albums.publish(albumId, editToken);
    const publication = await publications.getByToken(published.publicToken);

    expect(publication.album.title).toBe('Nosso começo');
    expect(publication.album.themeKey).toBe('papel');
    expect(publication.album.publishedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(publication.book.mode).toBe('composed');
    expect(publication.book.stats.photos).toBe(1);
    expect(publication.book.spreads.length).toBeGreaterThan(0);
    expect(
      publication.book.spreads.some((spread) => spread.photos[0]?.url?.startsWith('memory://get/')),
    ).toBe(true);
    expect(publication.people).toEqual([
      { name: 'Ana', role: 'CREATOR', relation: 'mãe', order: 0 },
    ]);
    expect(publication.letters[0]).toMatchObject({
      kind: 'LETTER',
      title: 'Para você',
      aiAssisted: true,
    });
    expect(publication.aiAssisted).toEqual({ letters: 1, notice: AI_ASSISTED_NOTICE });
    expect(publication.book.spreads.some((spread) => spread.letter?.aiAssisted)).toBe(true);
  });

  it('sem texto assistido, não exibe aviso de IA', async () => {
    const { harness, publications } = makePublication();
    const { albumId, editToken } = await createTestAlbum(harness);

    await addLetter(harness, albumId, {
      kind: 'LETTER',
      body: 'Escrito por mim, sem ajuda.',
    });

    const published = await harness.albums.publish(albumId, editToken);
    const publication = await publications.getByToken(published.publicToken);

    expect(publication.aiAssisted).toEqual({ letters: 0, notice: null });
  });

  it('status reflete rascunho, publicação, contagens e rotação', async () => {
    const { harness, publications } = makePublication();
    const { albumId, editToken } = await createTestAlbum(harness);

    await harness.store.createPerson({ albumId, role: 'CREATOR', name: 'Ana', order: 0 });
    await harness.store.createSpread({
      albumId,
      layoutId: 'cover',
      order: 0,
      data: { title: 'Capa' },
    });
    await addLetter(harness, albumId, {
      kind: 'LETTER',
      body: 'Uma memória.',
      aiAssisted: true,
    });

    const draft = await publications.status(albumId, editToken);
    expect(draft).toMatchObject({
      albumId,
      status: 'DRAFT',
      hasActiveLink: false,
      publishedAt: null,
      expiresAt: null,
      storedSpreads: 1,
      people: 1,
      letters: 1,
      aiAssistedLetters: 1,
      bookReady: true,
    });

    const published = await harness.albums.publish(albumId, editToken);
    const active = await publications.status(albumId, editToken);
    expect(active.status).toBe('PUBLISHED');
    expect(active.hasActiveLink).toBe(true);
    expect(active.publishedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(active.expiresAt).toBe('2026-01-31T00:00:00.000Z');

    harness.advance(60 * 60 * 1000);
    const rotated = await harness.albums.publish(albumId, editToken, { rotate: true });
    expect(rotated.rotated).toBe(true);
    expect(rotated.publicToken).not.toBe(published.publicToken);
    expect(rotated.album.publishedAt?.toISOString()).toBe('2026-01-01T00:00:00.000Z');

    const afterRotate = await publications.status(albumId, editToken);
    expect(afterRotate.hasActiveLink).toBe(true);

    await expect(publications.getByToken(published.publicToken)).rejects.toMatchObject({
      status: 404,
    });
    await expect(publications.getByToken(rotated.publicToken)).resolves.toBeTruthy();
  });

  it('token inválido, link despublicado e link expirado devolvem o mesmo 404', async () => {
    const { harness, publications } = makePublication();
    const { albumId, editToken } = await createTestAlbum(harness);
    const published = await harness.albums.publish(albumId, editToken);

    const invalid = await capture(publications.getByToken('pub_invalido'));
    expect(invalid.status).toBe(404);

    await harness.albums.unpublish(albumId, editToken);
    const unpublished = await capture(publications.getByToken(published.publicToken));
    expect(unpublished.status).toBe(404);
    expect(unpublished.message).toBe(invalid.message);

    const status = await publications.status(albumId, editToken);
    expect(status.status).toBe('UNPUBLISHED');
    expect(status.hasActiveLink).toBe(false);

    const republished = await harness.albums.publish(albumId, editToken);
    harness.advance(31 * 24 * 60 * 60 * 1000);
    const expired = await capture(publications.getByToken(republished.publicToken));
    expect(expired.status).toBe(404);
  });

  it('resolve só o cabeçalho público sem montar o livro', async () => {
    const { harness, publications } = makePublication();
    const { albumId, editToken } = await createTestAlbum(harness, { title: 'Só capa' });
    const published = await harness.albums.publish(albumId, editToken);

    const album = await publications.albumByToken(published.publicToken);
    expect(album).toMatchObject({
      title: 'Só capa',
      themeKey: 'papel',
      publishedAt: '2026-01-01T00:00:00.000Z',
    });
    expect(album).not.toHaveProperty('book');

    await expect(publications.albumByToken('pub_invalido')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('usa os spreads salvos e propaga aiAssisted da carta original', async () => {
    const { harness, book, publications } = makePublication();
    const { albumId, editToken } = await createTestAlbum(harness, {
      title: 'Livro salvo',
    });

    await addPhoto(harness, albumId, 'retrato.jpg');
    await addLetter(harness, albumId, {
      kind: 'LETTER',
      title: 'Carta',
      body: 'Texto salvo com revisão.',
      aiAssisted: true,
    });

    const applied = await book.apply(albumId, editToken, {
      seed: 'teste-publicacao',
      replace: false,
    });
    expect(applied.book.mode).toBe('stored');

    const published = await harness.albums.publish(albumId, editToken);
    const publication = await publications.getByToken(published.publicToken);

    expect(publication.book.mode).toBe('stored');
    expect(publication.book.spreads).toHaveLength(applied.book.spreads.length);
    expect(publication.book.spreads.some((spread) => spread.letter?.aiAssisted)).toBe(true);
    expect(publication.aiAssisted.letters).toBe(1);
  });
});
