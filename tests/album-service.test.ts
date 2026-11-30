import { describe, expect, it } from 'vitest';
import type { AppError } from '@/server/errors';
import { makeHarness, createTestAlbum, TEST_PUBLIC_URL } from './helpers';

async function capture(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
    throw new Error('esperava erro');
  } catch (error) {
    return error as AppError;
  }
}

describe('AlbumService', () => {
  it('cria álbum em rascunho com tokens opacos', async () => {
    const harness = makeHarness();
    const { album, editToken } = await harness.albums.create({
      locale: 'pt-BR',
      themeKey: 'papel',
      title: 'Nosso começo',
    });

    expect(album.status).toBe('DRAFT');
    expect(album.slug).toMatch(/^[a-z0-9]{12}$/);
    expect(editToken.startsWith('edt_')).toBe(true);
    expect(album.editTokenHash).not.toBe(editToken);
    expect(album.editTokenLookup).not.toBe(editToken);
    expect(album.editTokenHash.startsWith('$argon2id$')).toBe(true);
    expect(harness.store.audits.map((entry) => entry.action)).toContain('album.create');
  });

  it('lê o álbum com o token certo', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);

    const album = await harness.albums.getForEdit(albumId, editToken);
    expect(album.id).toBe(albumId);
  });

  it('token errado e álbum inexistente devolvem o mesmo 404', async () => {
    const harness = makeHarness();
    const { albumId } = await createTestAlbum(harness);

    const wrongToken = await capture(harness.albums.getForEdit(albumId, 'edt_errado'));
    const missingAlbum = await capture(harness.albums.getForEdit('album-que-nao-existe', 'edt_x'));
    const missingToken = await capture(harness.albums.getForEdit(albumId, null));

    for (const error of [wrongToken, missingAlbum, missingToken]) {
      expect(error.status).toBe(404);
      expect(error.code).toBe('not_found');
      expect(error.message).toBe('Não encontrado.');
    }
  });

  it('atualiza campos e registra auditoria', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);

    const updated = await harness.albums.update(albumId, editToken, {
      title: 'Outro título',
      themeKey: 'noite',
    });

    expect(updated.title).toBe('Outro título');
    expect(updated.themeKey).toBe('noite');
    expect(harness.store.audits.at(-1)?.action).toBe('album.update');
  });

  it('publica uma vez e devolve o token apenas na primeira vez', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);

    const first = await harness.albums.publish(albumId, editToken);
    expect(first.alreadyPublished).toBe(false);
    expect(first.publicToken?.startsWith('pub_')).toBe(true);
    expect(first.publicUrl).toBe(`${TEST_PUBLIC_URL}/a/${first.publicToken}`);
    expect(first.album.status).toBe('PUBLISHED');

    const second = await harness.albums.publish(albumId, editToken);
    expect(second.alreadyPublished).toBe(true);
    expect(second.publicToken).toBeNull();
    expect(second.publicUrl).toBeNull();
  });

  it('lê o álbum público com pessoas, spreads e cartas', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);

    await harness.content.addPerson(albumId, editToken, { role: 'CREATOR', name: 'Ana' });
    await harness.content.addSpread(albumId, editToken, { layoutId: 'cover', data: {} });
    await harness.content.addLetter(albumId, editToken, {
      kind: 'DEDICATION',
      body: 'Para você.',
    });

    const published = await harness.albums.publish(albumId, editToken);
    const album = await harness.albums.getPublic(published.publicToken);

    expect(album.title).toBeNull();
    expect(album.people).toHaveLength(1);
    expect(album.people[0]?.name).toBe('Ana');
    expect(album.spreads).toHaveLength(1);
    expect(album.spreads[0]?.layoutId).toBe('cover');
    expect(album.letters[0]?.body).toBe('Para você.');
  });

  it('token público errado devolve 404 idêntico', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);
    const published = await harness.albums.publish(albumId, editToken);

    const wrong = await capture(harness.albums.getPublic('pub_errado'));
    const missing = await capture(harness.albums.getPublic(null));

    expect(wrong.status).toBe(404);
    expect(wrong.message).toBe(missing.message);
    expect(published.publicToken).not.toBe('pub_errado');
  });

  it('despublicar invalida o link imediatamente', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);
    const published = await harness.albums.publish(albumId, editToken);

    await harness.albums.unpublish(albumId, editToken);

    await expect(harness.albums.getPublic(published.publicToken)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('link expirado devolve 404; republicar gera outro token', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);
    const published = await harness.albums.publish(albumId, editToken);

    harness.advance(31 * 24 * 60 * 60 * 1000);

    await expect(harness.albums.getPublic(published.publicToken)).rejects.toMatchObject({
      status: 404,
    });

    const republished = await harness.albums.publish(albumId, editToken);
    expect(republished.publicToken).not.toBe(published.publicToken);
    await expect(harness.albums.getPublic(republished.publicToken)).resolves.toBeTruthy();
  });

  it('apagar remove o álbum do acesso de edição e público', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);
    const published = await harness.albums.publish(albumId, editToken);

    await harness.albums.remove(albumId, editToken);

    await expect(harness.albums.getForEdit(albumId, editToken)).rejects.toMatchObject({
      status: 404,
    });
    await expect(harness.albums.getPublic(published.publicToken)).rejects.toMatchObject({
      status: 404,
    });
    expect(harness.store.audits.at(-1)?.action).toBe('album.delete');
  });

  it('anexa o rascunho do cookie ao criar o álbum', async () => {
    const harness = makeHarness();
    const view = await harness.drafts.get(null);

    const result = await harness.albums.create(
      { locale: 'pt-BR', themeKey: 'papel' },
      { draftCookieHash: view.draft.cookieHash },
    );

    const draft = await harness.drafts.find(view.cookieToken);
    expect(draft?.albumId).toBe(result.album.id);
  });

  it('não aceita token de outro álbum', async () => {
    const harness = makeHarness();
    const a = await createTestAlbum(harness);
    const b = await createTestAlbum(harness);

    await expect(harness.albums.getForEdit(a.albumId, b.editToken)).rejects.toMatchObject({
      status: 404,
    });
  });
});
