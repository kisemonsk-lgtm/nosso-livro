import { randomUUID } from 'node:crypto';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import type { AppError } from '@/server/errors';
import { MemoryStorage } from '@/server/media/storage';
import { BookService } from '@/server/services/book-service';
import { ExportService } from '@/server/services/export-service';
import { TEST_SECRET, createTestAlbum, makeHarness, type Harness } from './helpers';

async function capture(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
    throw new Error('esperava erro');
  } catch (error) {
    return error as AppError;
  }
}

function makeExport(options: { maxArchiveBytes?: number } = {}) {
  const harness = makeHarness();
  const storage = new MemoryStorage();
  const book = new BookService({
    store: harness.store,
    secret: TEST_SECRET,
    storage,
    presignTtlSeconds: 900,
  });
  const exporter = new ExportService({
    store: harness.store,
    secret: TEST_SECRET,
    storage,
    book,
    now: () => harness.clock.current,
    maxArchiveBytes: options.maxArchiveBytes,
  });

  return { harness, storage, book, exporter };
}

async function addPhoto(
  harness: Harness,
  storage: MemoryStorage,
  albumId: string,
  options: { name?: string; putObject?: boolean; bytes?: Buffer } = {},
) {
  const asset = await harness.store.createAsset({
    albumId,
    kind: 'IMAGE',
    bucket: 'livro',
    storageKey: `originals/${randomUUID()}`,
    originalName: options.name ?? 'foto.jpg',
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

  const key = `variants/${asset.id}/1280.webp`;
  await harness.store.upsertVariant({
    assetId: asset.id,
    label: '1280',
    format: 'webp',
    width: 1280,
    height: null,
    storageKey: key,
    bytes: 10,
  });

  if (options.putObject !== false) {
    await storage.put(key, options.bytes ?? Buffer.from('foto-webp'), 'image/webp');
  }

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

async function addTrack(harness: Harness, storage: MemoryStorage, albumId: string) {
  const clipKey = `clips/${randomUUID()}.m4a`;
  await storage.put(clipKey, Buffer.from('clipe-m4a'), 'audio/mp4');

  return harness.store.createAlbumTrack({
    albumId,
    title: 'Canção da casa',
    artist: 'Nós',
    license: 'CC BY',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    clipKey,
    order: 0,
    startMs: 0,
    endMs: 30_000,
  });
}

async function seedStoredBook() {
  const context = makeExport();
  const album = await createTestAlbum(context.harness, { title: 'Nosso começo' });

  await context.harness.store.createPerson({
    albumId: album.albumId,
    role: 'CREATOR',
    name: 'Ana',
    relation: 'mãe',
    order: 0,
  });
  const photo = await addPhoto(context.harness, context.storage, album.albumId, {
    name: 'praia.jpg',
  });
  await addLetter(context.harness, album.albumId, {
    kind: 'LETTER',
    title: 'Para você',
    body: 'A casa era pequena, mas cabia tudo.',
    aiAssisted: true,
  });
  await addTrack(context.harness, context.storage, album.albumId);

  const applied = await context.book.apply(album.albumId, album.editToken, {
    seed: 'export-teste',
    replace: false,
  });

  return {
    ...context,
    ...album,
    applied,
    photoVariantKey: `variants/${photo.id}/1280.webp`,
  };
}

describe('ExportService', () => {
  it('monta o manifesto com spreads, pessoas, cartas, IA e arquivos previstos', async () => {
    const context = await seedStoredBook();
    const manifest = await context.exporter.manifest(context.albumId, context.editToken);

    expect(manifest.version).toBe(1);
    expect(manifest.album.title).toBe('Nosso começo');
    expect(manifest.album.themeKey).toBe('papel');
    expect(manifest.book.mode).toBe('stored');
    expect(manifest.spreads).toHaveLength(context.applied.book.spreads.length);
    expect(manifest.people).toEqual([{ name: 'Ana', role: 'CREATOR', relation: 'mãe', order: 0 }]);
    expect(manifest.aiAssisted.letters).toBe(1);
    expect(manifest.aiAssisted.notice).toContain('inteligência artificial');
    expect(manifest.music[0]).toMatchObject({
      title: 'Canção da casa',
      artist: 'Nós',
      license: 'CC BY',
    });
    expect(manifest.music[0]?.file).toMatch(/^musica\/001-.*\.m4a$/);

    const photoFiles = manifest.files.filter((file) => file.kind === 'photo');
    expect(photoFiles).toHaveLength(1);
    expect(photoFiles[0]?.path).toMatch(/^fotos\/001-.*\.webp$/);
    expect(photoFiles[0]?.contentType).toBe('image/webp');
    expect(manifest.files.some((file) => file.path === 'livro.txt')).toBe(true);
    expect(manifest.files.some((file) => file.path === 'LEIA-ME.txt')).toBe(true);

    const withPhoto = manifest.spreads.find((spread) => spread.photoFiles.length > 0);
    expect(withPhoto?.photoFiles[0]).toBe(photoFiles[0]?.path);
    expect(manifest.spreads.some((spread) => spread.audioFile)).toBe(true);
    expect(manifest.spreads.some((spread) => spread.letter?.aiAssisted)).toBe(true);
    expect(manifest.warnings).toEqual([]);
  });

  it('gera um ZIP com manifesto, texto, foto e clipe', async () => {
    const context = await seedStoredBook();
    const archive = await context.exporter.archive(context.albumId, context.editToken);

    expect(archive.filename).toMatch(/^nosso-livro-nosso-comeco-2026-01-01\.zip$/);
    expect(archive.data.length).toBeGreaterThan(100);

    const zip = await JSZip.loadAsync(archive.data);
    const names = Object.keys(zip.files);
    expect(names).toContain('manifest.json');
    expect(names).toContain('livro.txt');
    expect(names).toContain('LEIA-ME.txt');

    const photoPath = archive.manifest.files.find((file) => file.kind === 'photo')?.path;
    const audioPath = archive.manifest.files.find((file) => file.kind === 'audio')?.path;
    expect(photoPath).toBeTruthy();
    expect(audioPath).toBeTruthy();
    expect(names).toContain(photoPath);
    expect(names).toContain(audioPath);

    const photo = await zip.file(photoPath as string)?.async('nodebuffer');
    expect(photo?.toString()).toBe('foto-webp');
    const audio = await zip.file(audioPath as string)?.async('nodebuffer');
    expect(audio?.toString()).toBe('clipe-m4a');

    const manifest = JSON.parse(
      (await zip.file('manifest.json')?.async('string')) ?? '{}',
    ) as typeof archive.manifest;
    expect(manifest.album.title).toBe('Nosso começo');
    expect(manifest.files).toHaveLength(archive.manifest.files.length);

    const text = (await zip.file('livro.txt')?.async('string')) ?? '';
    expect(text).toContain('Nosso começo');
    expect(text).toContain('A casa era pequena');
    expect(text).toContain('Canção da casa');
    const readme = (await zip.file('LEIA-ME.txt')?.async('string')) ?? '';
    expect(readme).toContain('PDF');
  });

  it('exporta a prévia composta quando o livro ainda não foi salvo', async () => {
    const context = makeExport();
    const album = await createTestAlbum(context.harness, { title: 'Prévia' });
    await addPhoto(context.harness, context.storage, album.albumId, { name: 'retrato.jpg' });
    await addLetter(context.harness, album.albumId, {
      kind: 'LETTER',
      body: 'Ainda em prévia.',
    });

    const manifest = await context.exporter.manifest(album.albumId, album.editToken);
    expect(manifest.book.mode).toBe('composed');
    expect(manifest.spreads.length).toBeGreaterThan(0);
    expect(manifest.files.some((file) => file.kind === 'photo')).toBe(true);

    const archive = await context.exporter.archive(album.albumId, album.editToken);
    const zip = await JSZip.loadAsync(archive.data);
    expect(Object.keys(zip.files)).toContain('manifest.json');
  });

  it('continua o ZIP quando uma variante não está no storage e registra aviso', async () => {
    const context = await seedStoredBook();
    const manifestBefore = await context.exporter.manifest(context.albumId, context.editToken);
    const photoPath = manifestBefore.files.find((file) => file.kind === 'photo')?.path;
    expect(photoPath).toBeTruthy();

    context.storage.objects.delete(context.photoVariantKey);

    const archive = await context.exporter.archive(context.albumId, context.editToken);
    expect(archive.manifest.warnings.some((warning) => warning.code === 'missing_media')).toBe(
      true,
    );
    expect(archive.manifest.files.some((file) => file.kind === 'photo')).toBe(false);

    const zip = await JSZip.loadAsync(archive.data);
    expect(Object.keys(zip.files)).not.toContain(photoPath);
  });

  it('recusa arquivo acima do limite', async () => {
    const small = makeExport({ maxArchiveBytes: 4 });
    const album = await createTestAlbum(small.harness, { title: 'Grande' });
    await addPhoto(small.harness, small.storage, album.albumId, {
      bytes: Buffer.from('conteudo-maior-que-quatro'),
    });
    await addLetter(small.harness, album.albumId, { kind: 'LETTER', body: 'Texto.' });
    await small.book.apply(album.albumId, album.editToken, { seed: 'limite', replace: false });

    const error = await capture(small.exporter.archive(album.albumId, album.editToken));
    expect(error.status).toBe(413);
    expect(error.code).toBe('export_too_large');
  });

  it('token errado devolve 404', async () => {
    const context = await seedStoredBook();
    const error = await capture(context.exporter.manifest(context.albumId, 'edt_token_errado'));
    expect(error.status).toBe(404);
    expect(error.code).toBe('not_found');
  });
});
