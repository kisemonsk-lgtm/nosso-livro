import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { AssetVariantRecord, LetterKind } from '@/server/domain';
import { MemoryStorage } from '@/server/media/storage';
import { BookService, chooseVariant } from '@/server/services/book-service';
import { TEST_SECRET, createTestAlbum, makeHarness, type Harness } from './helpers';

function makeBook() {
  const harness = makeHarness();
  const storage = new MemoryStorage();
  const book = new BookService({
    store: harness.store,
    secret: TEST_SECRET,
    storage,
    presignTtlSeconds: 900,
  });

  return { harness, storage, book };
}

async function addImage(
  harness: Harness,
  albumId: string,
  options: {
    name?: string;
    width?: number;
    height?: number;
    ready?: boolean;
    kind?: 'IMAGE' | 'AUDIO';
    variants?: Array<{
      label: string;
      format: string;
      width: number | null;
      key?: string;
    }> | null;
  } = {},
) {
  const kind = options.kind ?? 'IMAGE';
  const asset = await harness.store.createAsset({
    albumId,
    kind,
    bucket: 'livro',
    storageKey: `originals/${randomUUID()}`,
    originalName: options.name ?? 'foto.jpg',
    mime: kind === 'AUDIO' ? 'audio/mpeg' : 'image/jpeg',
    bytes: 100,
  });

  await harness.store.updateAsset(asset.id, {
    status: options.ready === false ? 'PROCESSING' : 'READY',
    width: options.width ?? 1600,
    height: options.height ?? 1200,
    blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH',
    processedAt: new Date('2026-01-02'),
  });

  const variants =
    options.variants === null
      ? []
      : (options.variants ?? [{ label: '1280', format: 'webp', width: 1280 }]);

  for (const variant of variants) {
    await harness.store.upsertVariant({
      assetId: asset.id,
      label: variant.label,
      format: variant.format,
      width: variant.width,
      height: null,
      storageKey: variant.key ?? `variants/${asset.id}/${variant.label}.${variant.format}`,
      bytes: 10,
    });
  }

  return asset;
}

async function addLetter(
  harness: Harness,
  albumId: string,
  input: { kind: LetterKind; title?: string; body: string },
) {
  const letters = await harness.store.listLetters(albumId);
  return harness.store.createLetter({
    albumId,
    kind: input.kind,
    title: input.title ?? null,
    body: input.body,
    order: letters.length,
  });
}

function variant(width: number | null, format: string, assetId = 'asset'): AssetVariantRecord {
  return {
    id: `${assetId}-${format}-${width}`,
    assetId,
    label: String(width ?? 'x'),
    format,
    width,
    height: null,
    storageKey: `variants/${assetId}/${width}.${format}`,
    bytes: 10,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

async function seedBook() {
  const context = makeBook();
  const album = await createTestAlbum(context.harness, { title: 'Nosso começo' });
  const photos = [];

  for (let index = 0; index < 10; index += 1) {
    photos.push(
      await addImage(context.harness, album.albumId, {
        name: `foto-${index + 1}.jpg`,
        width: index % 3 === 0 ? 2400 : 1600,
        height: index % 3 === 0 ? 900 : 1200,
      }),
    );
  }

  const letter = await addLetter(context.harness, album.albumId, {
    kind: 'LETTER',
    title: 'Para você',
    body: 'Se um dia você abrir este livro, quero que saiba que a casa era pequena, mas cabia tudo.',
  });

  const quote = await addLetter(context.harness, album.albumId, {
    kind: 'QUOTE',
    body: 'Ficar também é uma forma de ir embora com alguém.',
  });

  return { ...context, ...album, photos, letter, quote };
}

describe('chooseVariant', () => {
  it('prefere WebP perto de 1280 px', () => {
    const chosen = chooseVariant([
      variant(640, 'webp'),
      variant(1280, 'webp'),
      variant(2560, 'jpeg'),
    ]);

    expect(chosen?.width).toBe(1280);
    expect(chosen?.format).toBe('webp');
  });

  it('sem WebP, usa a maior variante', () => {
    expect(chooseVariant([variant(640, 'jpeg'), variant(2560, 'jpeg')])?.width).toBe(2560);
    expect(chooseVariant([])).toBeNull();
  });
});

describe('BookService — pré-visualização', () => {
  it('compõe a partir de fotos READY e cartas, com URLs assinadas', async () => {
    const context = await seedBook();
    const book = await context.book.preview(context.albumId, context.editToken);

    expect(book.mode).toBe('composed');
    expect(book.title).toBe('Nosso começo');
    expect(book.spreads.length).toBeGreaterThan(3);
    expect(book.spreads[0]?.role).toBe('opening');
    expect(book.spreads.at(-1)?.layoutId).toBe('l34');
    expect(book.spreads.at(-1)?.letter?.kind).toBe('COLOPHON');
    expect(book.stats.photos).toBe(10);
    expect(book.stats.letters).toBeGreaterThanOrEqual(2);
    expect(book.warnings).not.toContain('missing_media');

    const urls = book.spreads.flatMap((spread) => spread.photos.map((photo) => photo.url));
    expect(urls).toHaveLength(10);
    expect(urls.every((url) => url?.startsWith('memory://get/'))).toBe(true);
  });

  it('ignora imagens que não estão READY e áudios', async () => {
    const context = makeBook();
    const album = await createTestAlbum(context.harness, { title: 'Só o pronto' });
    const ready = await addImage(context.harness, album.albumId, { name: 'pronta.jpg' });
    await addImage(context.harness, album.albumId, { name: 'processando.jpg', ready: false });
    await addImage(context.harness, album.albumId, { name: 'trilha.mp3', kind: 'AUDIO' });

    const book = await context.book.preview(album.albumId, album.editToken);

    expect(book.stats.photos).toBe(1);
    expect(book.spreads.flatMap((spread) => spread.photos.map((photo) => photo.id))).toEqual([
      ready.id,
    ]);
  });

  it('é determinístico para a mesma seed e varia com outra', async () => {
    const context = await seedBook();

    const first = await context.book.preview(context.albumId, context.editToken, { seed: 'ana' });
    const again = await context.book.preview(context.albumId, context.editToken, { seed: 'ana' });
    const other = await context.book.preview(context.albumId, context.editToken, { seed: 'bruno' });

    expect(again).toEqual(first);
    expect(other.spreads.map((spread) => spread.layoutId)).not.toEqual(
      first.spreads.map((spread) => spread.layoutId),
    );
  });

  it('usa o colofão persistido como fechamento', async () => {
    const context = makeBook();
    const album = await createTestAlbum(context.harness, { title: 'Com colofão' });
    await addImage(context.harness, album.albumId);
    await addLetter(context.harness, album.albumId, {
      kind: 'COLOPHON',
      title: 'Créditos',
      body: 'Feito entre o mar e a casa.',
    });

    const book = await context.book.preview(album.albumId, album.editToken);
    const closing = book.spreads.at(-1);

    expect(closing?.layoutId).toBe('l34');
    expect(closing?.title).toBe('Créditos');
    expect(closing?.letter?.body).toBe('Feito entre o mar e a casa.');
    expect(closing?.letter?.kind).toBe('COLOPHON');
  });

  it('devolve álbum vazio com aviso explícito', async () => {
    const context = makeBook();
    const album = await createTestAlbum(context.harness);

    const book = await context.book.preview(album.albumId, album.editToken);

    expect(book.spreads).toEqual([]);
    expect(book.warnings).toContain('empty_album');
    expect(book.stats.spreads).toBe(0);
  });
});

describe('BookService — aplicação', () => {
  it('persiste spreads e cartas e passa a ler o modo armazenado', async () => {
    const context = await seedBook();
    const preview = await context.book.preview(context.albumId, context.editToken, {
      seed: 'ana',
    });

    const result = await context.book.apply(context.albumId, context.editToken, {
      seed: 'ana',
      replace: false,
    });

    expect(result.created.spreads).toBe(preview.spreads.length);
    expect(result.created.letters).toBeGreaterThanOrEqual(2);
    expect(result.created.replaced).toBe(0);
    expect(result.book.mode).toBe('stored');

    const spreads = await context.harness.store.listSpreads(context.albumId);
    const letters = await context.harness.store.listLetters(context.albumId);

    expect(spreads).toHaveLength(result.created.spreads);
    expect(spreads.map((spread) => spread.order)).toEqual(spreads.map((_, index) => index));
    expect(spreads[0]?.data.role).toBe('opening');
    expect(spreads.at(-1)?.data.role).toBe('closing');
    expect(spreads[0]?.data.seed).toBe('ana');
    expect(letters).toHaveLength(result.created.letters);
    expect(letters.every((letter) => Boolean(letter.spreadId))).toBe(true);
    expect(letters.some((letter) => letter.id === context.letter.id)).toBe(true);
    expect(letters.some((letter) => letter.id === context.quote.id)).toBe(true);

    const letterSpread = spreads.find((spread) => Boolean(spread.data.letterId));
    expect(letterSpread?.data.letterId).toBeTruthy();

    const stored = await context.book.preview(context.albumId, context.editToken);
    expect(stored.mode).toBe('stored');
    expect(stored.spreads).toHaveLength(result.created.spreads);
    expect(stored.seed).toBe('ana');
    expect(stored.stats.photos).toBe(10);
    expect(stored.warnings).not.toContain('missing_media');
  });

  it('recusa sobrescrever sem replace e substitui com segurança', async () => {
    const context = makeBook();
    const album = await createTestAlbum(context.harness, { title: 'Substituir' });
    await addImage(context.harness, album.albumId, { name: 'nova.jpg' });

    const oldSpread = await context.harness.store.createSpread({
      albumId: album.albumId,
      layoutId: 'l01',
      order: 0,
      data: { photoIds: [] },
    });
    const attached = await addLetter(context.harness, album.albumId, {
      kind: 'LETTER',
      body: 'Carta antiga anexada.',
    });
    await context.harness.store.updateLetter(album.albumId, attached.id, {
      spreadId: oldSpread.id,
    });
    const loose = await addLetter(context.harness, album.albumId, {
      kind: 'DEDICATION',
      body: 'Carta solta que deve sobreviver.',
    });

    await expect(
      context.book.apply(album.albumId, album.editToken, { replace: false }),
    ).rejects.toMatchObject({ status: 409, code: 'already_composed' });

    const result = await context.book.apply(album.albumId, album.editToken, {
      seed: 'ana',
      replace: true,
    });

    expect(result.created.replaced).toBe(1);
    expect(await context.harness.store.listSpreads(album.albumId)).not.toContainEqual(
      expect.objectContaining({ id: oldSpread.id }),
    );

    const letters = await context.harness.store.listLetters(album.albumId);
    expect(letters.some((letter) => letter.id === attached.id)).toBe(false);
    expect(letters.some((letter) => letter.id === loose.id)).toBe(true);
  });

  it('trunca no limite de spreads e propaga o aviso', async () => {
    const context = await seedBook();

    const result = await context.book.apply(context.albumId, context.editToken, {
      seed: 'ana',
      replace: false,
      maxSpreads: 2,
    });

    expect(result.created.spreads).toBe(2);
    expect(result.book.warnings).toContain('truncated');
    expect(result.book.stats.spreads).toBe(2);
  });

  it('recusa aplicar um álbum sem fotos nem cartas', async () => {
    const context = makeBook();
    const album = await createTestAlbum(context.harness);

    await expect(
      context.book.apply(album.albumId, album.editToken, { replace: false }),
    ).rejects.toMatchObject({ status: 422 });
  });
});

describe('BookService — modo armazenado', () => {
  it('resolve dados, carta anexada, citação e mídia ausente', async () => {
    const context = makeBook();
    const album = await createTestAlbum(context.harness, { title: 'Salvo' });
    const image = await addImage(context.harness, album.albumId, { name: 'guardada.jpg' });

    const spread = await context.harness.store.createSpread({
      albumId: album.albumId,
      layoutId: 'l09',
      order: 0,
      data: {
        photoIds: ['sumiu', image.id],
        title: 'Memória guardada',
        text: 'Um texto que já estava salvo.',
        quote: { text: 'Uma frase', attribution: 'Ana' },
        letterKind: 'QUOTE',
        letter: 'Texto de reserva',
        seed: 'seed-salva',
      },
    });

    const letter = await addLetter(context.harness, album.albumId, {
      kind: 'LETTER',
      title: 'Carta real',
      body: 'Corpo que veio da entidade.',
    });
    await context.harness.store.updateLetter(album.albumId, letter.id, {
      spreadId: spread.id,
    });

    const book = await context.book.preview(album.albumId, album.editToken);

    expect(book.mode).toBe('stored');
    expect(book.seed).toBe('seed-salva');
    expect(book.warnings).toContain('missing_media');
    expect(book.stats.missingMedia).toBe(1);
    expect(book.spreads).toHaveLength(1);

    const only = book.spreads[0]!;
    expect(only.role).toBe('opening');
    expect(only.title).toBe('Memória guardada');
    expect(only.text).toBe('Um texto que já estava salvo.');
    expect(only.quote).toEqual({ text: 'Uma frase', attribution: 'Ana' });
    expect(only.letter?.title).toBe('Carta real');
    expect(only.letter?.body).toBe('Corpo que veio da entidade.');
    expect(only.letter?.kind).toBe('LETTER');
    expect(only.photos).toHaveLength(1);
    expect(only.photos[0]?.url).toContain('memory://get/');
  });

  it('marca variante ausente como mídia faltando', async () => {
    const context = makeBook();
    const album = await createTestAlbum(context.harness);
    const image = await addImage(context.harness, album.albumId, { variants: null });

    await context.harness.store.createSpread({
      albumId: album.albumId,
      layoutId: 'l01',
      order: 0,
      data: { photoIds: [image.id] },
    });

    const book = await context.book.preview(album.albumId, album.editToken);

    expect(book.warnings).toContain('missing_media');
    expect(book.stats.missingMedia).toBe(1);
    expect(book.spreads[0]?.photos[0]?.url).toBeNull();
  });
});

describe('BookService — autenticação', () => {
  it('devolve o mesmo 404 para token inválido', async () => {
    const context = makeBook();
    const album = await createTestAlbum(context.harness);

    await expect(context.book.preview(album.albumId, 'edt_invalido')).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      context.book.apply(album.albumId, 'edt_invalido', { replace: false }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(context.book.preview(album.albumId, null)).rejects.toMatchObject({
      status: 404,
    });
  });
});
