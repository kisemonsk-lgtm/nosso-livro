import { describe, expect, it } from 'vitest';
import { composeAlbum } from '@/server/compose';
import type {
  AlbumRecord,
  AlbumTrackRecord,
  AssetRecord,
  LetterRecord,
  PersonRecord,
} from '@/server/domain';
import { MemoryStorage } from '@/server/media/storage';
import {
  buildRetrospective,
  selectTimelineEntries,
  type RetrospectiveEntry,
} from '@/server/retrospective';
import { BookService } from '@/server/services/book-service';
import { RetrospectiveService } from '@/server/services/retrospective-service';
import { TEST_SECRET, createTestAlbum, makeHarness, type Harness } from './helpers';

function photo(id: string, date: string, name: string): AssetRecord {
  const at = new Date(date);
  return {
    id,
    albumId: 'album-1',
    kind: 'IMAGE',
    status: 'READY',
    bucket: 'livro',
    storageKey: `photos/${id}.jpg`,
    originalName: name,
    mime: 'image/jpeg',
    bytes: 100,
    width: 1600,
    height: 1200,
    durationMs: null,
    blurhash: null,
    phash: null,
    checksum: null,
    waveform: null,
    attempts: 1,
    error: null,
    processedAt: at,
    createdAt: at,
    updatedAt: at,
  };
}

function letter(id: string, date: string, body: string, title = 'Carta'): LetterRecord {
  const at = new Date(date);
  return {
    id,
    albumId: 'album-1',
    spreadId: null,
    kind: 'LETTER',
    title,
    body,
    aiAssisted: false,
    order: 0,
    createdAt: at,
    updatedAt: at,
  };
}

function track(id: string, date: string, title: string): AlbumTrackRecord {
  const at = new Date(date);
  return {
    id,
    albumId: 'album-1',
    trackId: null,
    assetId: null,
    title,
    artist: 'Estúdio Nosso Livro',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    clipKey: null,
    order: 0,
    gainDb: 0,
    startMs: 0,
    endMs: 30_000,
    fadeInMs: 1200,
    fadeOutMs: 2000,
    createdAt: at,
    updatedAt: at,
  };
}

function person(id: string, name: string, order: number): PersonRecord {
  return {
    id,
    albumId: 'album-1',
    role: 'CREATOR',
    name,
    relation: null,
    order,
    createdAt: new Date('2026-01-01T12:00:00Z'),
  };
}

async function albumFor(harness: Harness, title = 'Retrospectiva'): Promise<AlbumRecord> {
  const created = await createTestAlbum(harness, { title });
  const album = await harness.store.findAlbumById(created.albumId);
  if (!album) throw new Error('álbum não criado');
  return { ...album, createdAt: new Date('2026-01-01T12:00:00Z') };
}

async function addImage(harness: Harness, storage: MemoryStorage, albumId: string, name: string) {
  const asset = await harness.store.createAsset({
    albumId,
    kind: 'IMAGE',
    bucket: 'livro',
    storageKey: `albums/${albumId}/image/${Math.random().toString(36).slice(2)}.jpg`,
    originalName: name,
    mime: 'image/jpeg',
    bytes: 100,
  });
  await harness.store.updateAsset(asset.id, {
    status: 'READY',
    width: 1600,
    height: 1200,
    processedAt: new Date('2026-01-10T12:00:00Z'),
  });
  const storageKey = `albums/${albumId}/image/${asset.id}.webp`;
  await harness.store.upsertVariant({
    assetId: asset.id,
    label: '1280',
    format: 'webp',
    width: 1280,
    storageKey,
    bytes: 10,
  });
  await storage.put(storageKey, Buffer.from('image'), 'image/webp');
  return asset;
}

describe('buildRetrospective', () => {
  it('agrupa fotos por mês, ordena a linha do tempo e calcula estatísticas', async () => {
    const harness = makeHarness();
    const album = await albumFor(harness);
    const view = buildRetrospective({
      album,
      photos: [
        photo('p1', '2026-01-10T12:00:00Z', 'primeira.jpg'),
        photo('p2', '2026-01-20T12:00:00Z', 'segunda.jpg'),
        photo('p3', '2026-03-05T12:00:00Z', 'terceira.jpg'),
      ],
      letters: [letter('l1', '2026-01-15T12:00:00Z', 'Uma carta com cinco palavras.', 'Para você')],
      tracks: [track('t1', '2026-02-02T12:00:00Z', 'Mar de dentro')],
      people: [person('u1', 'Ana', 0)],
      now: new Date('2026-04-01T12:00:00Z'),
    });

    expect(view.stats).toMatchObject({
      photos: 3,
      letters: 1,
      tracks: 1,
      people: 1,
      words: 5,
      months: 3,
    });
    expect(view.entries.map((entry) => entry.kind)).toEqual([
      'album',
      'photo',
      'letter',
      'music',
      'photo',
    ]);
    expect(view.entries[1]).toMatchObject({
      title: '2 fotos',
      periodLabel: 'janeiro de 2026',
      description: 'A primeira do mês é “primeira.jpg”.',
      photoId: 'p1',
    });
    expect(view.entries[4]).toMatchObject({ title: 'Uma foto', photoId: 'p3' });
    expect(view.range.label).toBe('Janeiro de 2026 — Março de 2026');
    expect(view.summary).toContain('3 fotos, 1 carta e 1 música');
    expect(view.summary).toContain('de janeiro de 2026 a março de 2026');
    expect(view.summary).toContain('5 palavras guardadas');
    expect(view.summary).toContain('A primeira memória é de 10 de janeiro de 2026');
    expect(view.highlights.firstPhoto).toMatchObject({ photoId: 'p1', alt: 'primeira.jpg' });
    expect(view.highlights.lastPhoto).toMatchObject({ photoId: 'p3', alt: 'terceira.jpg' });
    expect(view.highlights.longestLetter).toMatchObject({ id: 'l1', words: 5 });
    expect(view.generatedAt).toBe('2026-04-01T12:00:00.000Z');
    expect(view.warnings).toEqual([]);
  });

  it('devolve avisos explícitos para álbum vazio e para um único mês', async () => {
    const harness = makeHarness();
    const album = await albumFor(harness);

    const empty = buildRetrospective({
      album,
      photos: [],
      letters: [],
      tracks: [],
      people: [],
    });
    expect(empty.entries.map((entry) => entry.kind)).toEqual(['album']);
    expect(empty.warnings).toEqual(['empty_album', 'no_photos']);
    expect(empty.range.label).toBe('Sem memórias ainda');
    expect(empty.summary).toContain('Ainda não há memórias');

    const single = buildRetrospective({
      album,
      photos: [photo('p1', '2026-01-10T12:00:00Z', 'única.jpg')],
      letters: [],
      tracks: [],
      people: [],
    });
    expect(single.warnings).toEqual(['single_month']);
    expect(single.range.label).toBe('Janeiro de 2026');
    expect(single.summary).toContain('Tudo aconteceu em janeiro de 2026.');
  });

  it('escolhe uma amostra determinística com primeira, última e meio', () => {
    const entries: RetrospectiveEntry[] = Array.from({ length: 10 }, (_, index) => ({
      id: `e${index}`,
      kind: 'photo',
      date: `2026-01-${String(index + 1).padStart(2, '0')}T12:00:00.000Z`,
      dateLabel: `${index + 1} de janeiro de 2026`,
      periodLabel: 'janeiro de 2026',
      title: 'Uma foto',
      description: null,
      photoId: `p${index}`,
      photoIds: [`p${index}`],
      photoAlt: `Foto ${index}`,
    }));

    expect(selectTimelineEntries(entries, 4).map((entry) => entry.photoId)).toEqual([
      'p0',
      'p3',
      'p6',
      'p9',
    ]);
    expect(selectTimelineEntries(entries, 1).map((entry) => entry.photoId)).toEqual(['p0']);
    expect(selectTimelineEntries(entries, 0)).toEqual([]);
  });
});

describe('composeAlbum — retrospectiva', () => {
  it('insere capítulo, resumo e linha do tempo antes do fechamento', () => {
    const album = composeAlbum({
      title: 'Nosso livro',
      sections: [
        {
          photos: [
            { id: 'p1', alt: 'Foto 1' },
            { id: 'p2', alt: 'Foto 2' },
            { id: 'p3', alt: 'Foto 3' },
          ],
        },
      ],
      retrospective: {
        summary: 'Três fotos e uma história.',
        entries: [
          {
            id: 'e1',
            date: 'janeiro de 2026',
            title: 'Uma foto',
            text: 'O começo.',
            photoId: 'p1',
            photoIds: ['p1', 'p2'],
          },
          {
            id: 'e2',
            date: 'março de 2026',
            title: 'Outra foto',
            text: 'O meio.',
            photoId: 'p3',
            photoIds: ['p3'],
          },
        ],
      },
    });

    expect(album.spreads.map((spread) => spread.layoutId)).toContain('l25');
    expect(album.spreads.map((spread) => spread.layoutId)).toContain('l13');
    expect(album.spreads.filter((spread) => spread.layoutId === 'l22')).toHaveLength(2);
    expect(album.stats.retrospective).toBe(4);
    expect(album.stats.photos).toBe(3);
    expect(album.warnings).not.toContain('adjacent_repeat');

    const photoIds = album.spreads.flatMap((spread) => spread.photos.map((item) => item.id));
    expect(new Set(photoIds).size).toBe(photoIds.length);
    expect(photoIds).toContain('p1');
    expect(photoIds).toContain('p2');
    expect(photoIds).toContain('p3');

    const opening = album.spreads.find((spread) => spread.role === 'opening');
    expect(opening?.photos[0]?.id).toBe('p1');
    expect(
      album.spreads
        .filter((spread) => spread.layoutId === 'l22')
        .map((spread) => spread.photos[0]?.id),
    ).toEqual(['p2', 'p3']);
  });

  it('funciona apenas com a retrospectiva e ignora foto inexistente', () => {
    const album = composeAlbum({
      sections: [
        {
          photos: [
            { id: 'p1', alt: 'Foto 1' },
            { id: 'p2', alt: 'Foto 2' },
          ],
        },
      ],
      retrospective: {
        entries: [
          { id: 'e1', date: 'janeiro de 2026', photoId: 'nao-existe' },
          { id: 'e2', date: 'janeiro de 2026', photoId: 'p2' },
        ],
      },
    });

    expect(album.spreads.filter((spread) => spread.layoutId === 'l22')).toHaveLength(1);
    expect(album.stats.retrospective).toBe(2);
    expect(album.stats.photos).toBe(2);
  });
});

describe('RetrospectiveService', () => {
  it('assina as fotos e devolve a linha do tempo do álbum', async () => {
    const harness = makeHarness();
    const storage = new MemoryStorage();
    const created = await createTestAlbum(harness, { title: 'Com retrospectiva' });
    await addImage(harness, storage, created.albumId, 'varanda.jpg');
    await harness.store.createLetter({
      albumId: created.albumId,
      kind: 'LETTER',
      title: 'Para você',
      body: 'Uma carta curta.',
      order: 0,
    });
    await harness.store.createAlbumTrack({
      albumId: created.albumId,
      title: 'Mar de dentro',
      artist: 'Estúdio',
      license: 'CC0 1.0',
      order: 0,
    });

    const service = new RetrospectiveService({
      store: harness.store,
      secret: TEST_SECRET,
      storage,
      presignTtlSeconds: 900,
      now: () => new Date('2026-04-01T12:00:00Z'),
    });

    const view = await service.get(created.albumId, created.editToken);

    expect(view.stats).toMatchObject({ photos: 1, letters: 1, tracks: 1, words: 3 });
    expect(view.generatedAt).toBe('2026-04-01T12:00:00.000Z');
    expect(view.entries.find((entry) => entry.kind === 'photo')?.photoUrl).toContain(
      'memory://get/',
    );
    expect(view.entries.find((entry) => entry.kind === 'letter')?.title).toBe('Para você');
    expect(view.entries.find((entry) => entry.kind === 'music')?.title).toBe('Mar de dentro');
    expect(view.warnings).toEqual(['single_month']);
  });

  it('marca mídia ausente quando a foto não tem variante', async () => {
    const harness = makeHarness();
    const storage = new MemoryStorage();
    const created = await createTestAlbum(harness);
    const asset = await harness.store.createAsset({
      albumId: created.albumId,
      kind: 'IMAGE',
      bucket: 'livro',
      storageKey: `albums/${created.albumId}/image/sem-variante.jpg`,
      originalName: 'sem-variante.jpg',
      mime: 'image/jpeg',
      bytes: 100,
    });
    await harness.store.updateAsset(asset.id, {
      status: 'READY',
      width: 1600,
      height: 1200,
    });

    const service = new RetrospectiveService({
      store: harness.store,
      secret: TEST_SECRET,
      storage,
      presignTtlSeconds: 900,
    });

    const view = await service.get(created.albumId, created.editToken);
    expect(view.warnings).toContain('missing_media');
    expect(view.entries.find((entry) => entry.kind === 'photo')?.photoUrl).toBeNull();
  });

  it('devolve 404 para token inválido', async () => {
    const harness = makeHarness();
    const storage = new MemoryStorage();
    const created = await createTestAlbum(harness);
    const service = new RetrospectiveService({
      store: harness.store,
      secret: TEST_SECRET,
      storage,
      presignTtlSeconds: 900,
    });

    await expect(service.get(created.albumId, 'edt_errado')).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('BookService — retrospectiva', () => {
  it('inclui a retrospectiva na prévia, persiste o marcador e resolve no modo salvo', async () => {
    const harness = makeHarness();
    const storage = new MemoryStorage();
    const created = await createTestAlbum(harness, { title: 'Livro com retrospectiva' });
    await addImage(harness, storage, created.albumId, 'primeira.jpg');
    await addImage(harness, storage, created.albumId, 'segunda.jpg');
    await harness.store.createLetter({
      albumId: created.albumId,
      kind: 'LETTER',
      title: 'Uma carta',
      body: 'Texto da carta.',
      order: 0,
    });

    const book = new BookService({
      store: harness.store,
      secret: TEST_SECRET,
      storage,
      presignTtlSeconds: 900,
    });

    const preview = await book.preview(created.albumId, created.editToken, {
      seed: 'retro',
      retrospective: true,
    });

    expect(preview.retrospective).toBeDefined();
    expect(preview.retrospective?.stats.photos).toBe(2);
    expect(
      preview.spreads.some((spread) => spread.retrospective && spread.layoutId === 'l22'),
    ).toBe(true);
    expect(preview.stats.retrospective).toBeGreaterThanOrEqual(3);

    const applied = await book.apply(created.albumId, created.editToken, {
      seed: 'retro',
      replace: false,
      retrospective: true,
    });
    expect(applied.created.retrospective).toBeGreaterThanOrEqual(3);

    const stored = await book.preview(created.albumId, created.editToken);
    expect(stored.mode).toBe('stored');
    expect(stored.spreads.some((spread) => spread.retrospective)).toBe(true);
    expect(stored.stats.retrospective).toBeGreaterThanOrEqual(3);

    const records = await harness.store.listSpreads(created.albumId);
    expect(records.some((record) => record.data.retrospective === true)).toBe(true);
  });

  it('não inclui retrospectiva quando o pedido não a habilita', async () => {
    const harness = makeHarness();
    const storage = new MemoryStorage();
    const created = await createTestAlbum(harness);
    await addImage(harness, storage, created.albumId, 'foto.jpg');

    const book = new BookService({
      store: harness.store,
      secret: TEST_SECRET,
      storage,
      presignTtlSeconds: 900,
    });

    const preview = await book.preview(created.albumId, created.editToken);
    expect(preview.retrospective).toBeUndefined();
    expect(preview.stats.retrospective).toBe(0);
  });
});
