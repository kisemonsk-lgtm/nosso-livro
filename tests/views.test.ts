import { describe, expect, it } from 'vitest';
import { albumView, draftView, letterView, personView, spreadView } from '@/server/context';
import type { AlbumRecord, DraftRecord } from '@/server/domain';

const album: AlbumRecord = {
  id: 'alb_1',
  slug: 'abc123',
  status: 'DRAFT',
  title: 'Nosso',
  locale: 'pt-BR',
  themeKey: 'papel',
  settings: { surprise: false },
  contentHash: null,
  editTokenHash: '$argon2id$segredo',
  editTokenLookup: 'lookup-secreto',
  publicTokenHash: '$argon2id$publico',
  publicTokenLookup: 'lookup-publico',
  publicTokenExpiresAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  publishedAt: null,
  expiresAt: null,
  deletedAt: null,
};

describe('views', () => {
  it('albumView não vaza hash, lookup nem token', () => {
    const view = albumView(album);
    const json = JSON.stringify(view);

    expect(json).not.toContain('argon2');
    expect(json).not.toContain('lookup');
    expect(json).not.toContain('editToken');
    expect(view.hasPublicToken).toBe(true);
    expect(view.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('personView mantém só campos públicos', () => {
    const view = personView({
      id: 'p1',
      role: 'CREATOR',
      name: 'Ana',
      relation: 'amiga',
      order: 0,
    });
    expect(view).toEqual({ id: 'p1', role: 'CREATOR', name: 'Ana', relation: 'amiga', order: 0 });
  });

  it('spreadView e letterView achatam o necessário', () => {
    expect(
      spreadView({
        id: 's1',
        layoutId: 'cover',
        chapterId: null,
        order: 2,
        locked: true,
        data: { a: 1 },
      }),
    ).toEqual({
      id: 's1',
      layoutId: 'cover',
      chapterId: null,
      order: 2,
      locked: true,
      data: { a: 1 },
    });

    expect(
      letterView({
        id: 'l1',
        kind: 'QUOTE',
        title: null,
        body: 'Oi',
        spreadId: 's1',
        order: 0,
      }),
    ).toEqual({ id: 'l1', kind: 'QUOTE', title: null, body: 'Oi', spreadId: 's1', order: 0 });
  });

  it('draftView serializa datas', () => {
    const draft: DraftRecord = {
      id: 'd1',
      albumId: null,
      cookieHash: 'hash',
      payload: { step: 1 },
      revision: 3,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-02T00:00:00Z'),
      expiresAt: new Date('2026-02-01T00:00:00Z'),
    };

    const view = draftView(draft);
    expect(view.updatedAt).toBe('2026-01-02T00:00:00.000Z');
    expect(JSON.stringify(view)).not.toContain('hash');
  });
});
