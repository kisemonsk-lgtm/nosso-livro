import { describe, expect, it } from 'vitest';
import { ConflictError } from '@/server/errors';
import { createTestAlbum, makeHarness } from './helpers';

describe('DraftService', () => {
  it('cria rascunho novo quando não há cookie', async () => {
    const harness = makeHarness();
    const view = await harness.drafts.get(null);

    expect(view.isNew).toBe(true);
    expect(view.cookieToken.startsWith('drf_')).toBe(true);
    expect(view.draft.revision).toBe(0);
    expect(view.draft.payload).toEqual({});
    expect(view.draft.albumId).toBeNull();
  });

  it('reaproveita o rascunho do cookie válido', async () => {
    const harness = makeHarness();
    const first = await harness.drafts.get(null);
    const second = await harness.drafts.get(first.cookieToken);

    expect(second.isNew).toBe(false);
    expect(second.draft.id).toBe(first.draft.id);
  });

  it('salva com controle de revisão', async () => {
    const harness = makeHarness();
    const view = await harness.drafts.get(null);

    const saved = await harness.drafts.put(view.cookieToken, {
      payload: { step: 2 },
      revision: 0,
    });

    expect(saved.revision).toBe(1);
    expect(saved.payload).toEqual({ step: 2 });

    await expect(
      harness.drafts.put(view.cookieToken, { payload: { step: 3 }, revision: 0 }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('devolve 404 sem cookie ou com cookie desconhecido', async () => {
    const harness = makeHarness();

    await expect(harness.drafts.put(null, { payload: {}, revision: 0 })).rejects.toMatchObject({
      status: 404,
    });

    await expect(
      harness.drafts.put('drf_desconhecido', { payload: {}, revision: 0 }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('expira e cria um rascunho novo em vez de reaproveitar', async () => {
    const harness = makeHarness();
    const view = await harness.drafts.get(null);

    harness.advance(31 * 24 * 60 * 60 * 1000);

    const after = await harness.drafts.get(view.cookieToken);
    expect(after.isNew).toBe(true);
    expect(after.draft.id).not.toBe(view.draft.id);

    await expect(
      harness.drafts.put(view.cookieToken, { payload: {}, revision: 0 }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('anexa rascunho a um álbum', async () => {
    const harness = makeHarness();
    const album = await createTestAlbum(harness);
    const view = await harness.drafts.get(null);

    await harness.drafts.attachToAlbum(view.cookieToken, album.albumId);

    const draft = await harness.drafts.find(view.cookieToken);
    expect(draft?.albumId).toBe(album.albumId);
  });
});
