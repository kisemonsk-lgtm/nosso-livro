import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { ImageProcessResult } from '@/server/media/image-processor';
import { MediaQueue } from '@/server/media/queue';
import { MemoryStorage } from '@/server/media/storage';
import { MediaWorker } from '@/server/media/worker';
import { MediaService, type MediaLimits } from '@/server/services/media-service';
import { createTestAlbum, makeHarness, TEST_SECRET } from '../helpers';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(128, 7),
]);

const WAV = Buffer.concat([Buffer.from('RIFF0000WAVE'), Buffer.alloc(128, 1)]);

const fakeImage: ImageProcessResult = {
  width: 1200,
  height: 800,
  blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH',
  phash: '0123456789abcdef',
  variants: [
    {
      label: '320',
      format: 'webp',
      data: Buffer.from('webp-variant'),
      width: 320,
      height: 213,
    },
  ],
};

const fakeAudio = {
  durationMs: 1000,
  waveform: { peaks: [0, 0.5, 1], buckets: 3, sampleRate: 8000 },
  variants: [
    { label: 'aac' as const, format: 'm4a' as const, data: Buffer.from('aac') },
    { label: 'opus' as const, format: 'ogg' as const, data: Buffer.from('opus') },
  ],
};

function makeMedia(
  options: {
    imageProcessor?: () => Promise<ImageProcessResult>;
    limits?: Partial<MediaLimits>;
  } = {},
) {
  const harness = makeHarness();
  const storage = new MemoryStorage();
  const imageProcessor = vi.fn(options.imageProcessor ?? (async () => fakeImage));
  const audioProcessor = vi.fn(async () => fakeAudio);

  const worker = new MediaWorker({
    store: harness.store,
    storage,
    imageProcessor,
    audioProcessor,
    widths: [320],
    formats: ['webp'],
  });

  const queue = new MediaQueue(async (id) => {
    await worker.process(id);
  }, 2);

  const media = new MediaService({
    store: harness.store,
    storage,
    queue,
    secret: TEST_SECRET,
    bucket: 'livro',
    presignTtlSeconds: 900,
    limits: options.limits,
  });

  return { harness, storage, media, queue, imageProcessor, audioProcessor };
}

async function uploadImage(
  context: ReturnType<typeof makeMedia>,
  albumId: string,
  token: string,
  buffer = PNG,
) {
  const presign = await context.media.presign(albumId, token, {
    albumId,
    kind: 'IMAGE',
    mime: 'image/png',
    bytes: buffer.length,
  });

  await context.storage.put(presign.asset.storageKey, buffer, 'image/png');
  return presign.asset.id;
}

describe('MediaService — imagens', () => {
  it('faz presign, commit, processa e lista variantes', async () => {
    const context = makeMedia();
    const album = await createTestAlbum(context.harness);
    const assetId = await uploadImage(context, album.albumId, album.editToken);

    const committed = await context.media.commit(assetId, album.editToken);
    expect(committed.status).toBe('PENDING');

    await context.queue.drain();

    const asset = await context.harness.store.findAsset(assetId);
    expect(asset?.status).toBe('READY');
    expect(asset?.width).toBe(1200);
    expect(asset?.blurhash).toContain('LKO');
    expect(asset?.attempts).toBe(1);

    const variants = await context.harness.store.listVariants(assetId);
    expect(variants).toHaveLength(1);
    expect(variants[0]?.format).toBe('webp');

    const view = await context.media.get(assetId, album.editToken);
    expect(view.variants[0]?.url).toContain('memory://get/');
    expect(JSON.stringify(view)).not.toContain('storageKey');
  });

  it('rejeita arquivo com conteúdo diferente do MIME e apaga o objeto', async () => {
    const context = makeMedia();
    const album = await createTestAlbum(context.harness);

    const fake = Buffer.from('isto é texto puro, não é um PNG');
    const assetId = await uploadImage(context, album.albumId, album.editToken, fake);

    await expect(context.media.commit(assetId, album.editToken)).rejects.toMatchObject({
      status: 422,
    });

    const asset = await context.harness.store.findAsset(assetId);
    expect(asset?.status).toBe('FAILED');
    expect(asset?.error).toContain('tipo declarado');
    expect(await context.storage.head(asset?.storageKey ?? '')).toBeNull();
  });

  it('commit é idempotente e não duplica variantes', async () => {
    const context = makeMedia();
    const album = await createTestAlbum(context.harness);
    const assetId = await uploadImage(context, album.albumId, album.editToken);

    await context.media.commit(assetId, album.editToken);
    await context.queue.drain();
    await context.media.commit(assetId, album.editToken);
    await context.queue.drain();

    expect(await context.harness.store.listVariants(assetId)).toHaveLength(1);
  });

  it('aplica limite por álbum', async () => {
    const context = makeMedia({ limits: { maxImagesPerAlbum: 1 } });
    const album = await createTestAlbum(context.harness);

    await context.media.presign(album.albumId, album.editToken, {
      albumId: album.albumId,
      kind: 'IMAGE',
      mime: 'image/png',
      bytes: PNG.length,
    });

    await expect(
      context.media.presign(album.albumId, album.editToken, {
        albumId: album.albumId,
        kind: 'IMAGE',
        mime: 'image/png',
        bytes: PNG.length,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('exige editToken em todas as operações', async () => {
    const context = makeMedia();
    const album = await createTestAlbum(context.harness);

    await expect(
      context.media.presign(album.albumId, 'edt_errado', {
        albumId: album.albumId,
        kind: 'IMAGE',
        mime: 'image/png',
        bytes: PNG.length,
      }),
    ).rejects.toMatchObject({ status: 404 });

    const assetId = await uploadImage(context, album.albumId, album.editToken);
    await expect(context.media.commit(assetId, 'edt_errado')).rejects.toMatchObject({
      status: 404,
    });
    await expect(context.media.list(album.albumId, 'edt_errado')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('retry reprocessa um asset que falhou', async () => {
    let calls = 0;
    const context = makeMedia({
      imageProcessor: async () => {
        calls += 1;
        if (calls === 1) throw new Error('falha simulada');
        return fakeImage;
      },
    });
    const album = await createTestAlbum(context.harness);
    const assetId = await uploadImage(context, album.albumId, album.editToken);

    await context.media.commit(assetId, album.editToken);
    await context.queue.drain();

    const failed = await context.harness.store.findAsset(assetId);
    expect(failed?.status).toBe('FAILED');
    expect(failed?.error).toContain('falha simulada');

    await context.media.retry(assetId, album.editToken);
    await context.queue.drain();

    const ready = await context.harness.store.findAsset(assetId);
    expect(ready?.status).toBe('READY');
    expect(ready?.attempts).toBe(2);
  });

  it('commit sem objeto no storage devolve 422', async () => {
    const context = makeMedia();
    const album = await createTestAlbum(context.harness);

    const presign = await context.media.presign(album.albumId, album.editToken, {
      albumId: album.albumId,
      kind: 'IMAGE',
      mime: 'image/png',
      bytes: PNG.length,
    });

    await expect(context.media.commit(presign.asset.id, album.editToken)).rejects.toMatchObject({
      status: 422,
    });
  });

  it('grava o checksum calculado quando o cliente não envia', async () => {
    const context = makeMedia();
    const album = await createTestAlbum(context.harness);
    const assetId = await uploadImage(context, album.albumId, album.editToken);

    await context.media.commit(assetId, album.editToken);
    await context.queue.drain();

    const asset = await context.harness.store.findAsset(assetId);
    expect(asset?.checksum).toBe(createHash('sha256').update(PNG).digest('hex'));
  });

  it('falha quando o checksum enviado não confere com o arquivo', async () => {
    const context = makeMedia();
    const album = await createTestAlbum(context.harness);
    const assetId = await uploadImage(context, album.albumId, album.editToken);

    await context.media.commit(assetId, album.editToken, 'a'.repeat(64));
    await context.queue.drain();

    const asset = await context.harness.store.findAsset(assetId);
    expect(asset?.status).toBe('FAILED');
    expect(asset?.error).toContain('checksum');
  });
});

describe('MediaService — áudio', () => {
  it('processa áudio e expõe waveform', async () => {
    const context = makeMedia();
    const album = await createTestAlbum(context.harness);

    const presign = await context.media.presign(album.albumId, album.editToken, {
      albumId: album.albumId,
      kind: 'AUDIO',
      mime: 'audio/wav',
      bytes: WAV.length,
    });

    await context.storage.put(presign.asset.storageKey, WAV, 'audio/wav');
    await context.media.commit(presign.asset.id, album.editToken);
    await context.queue.drain();

    const asset = await context.harness.store.findAsset(presign.asset.id);
    expect(asset?.status).toBe('READY');
    expect(asset?.durationMs).toBe(1000);
    expect(asset?.waveform).toMatchObject({ buckets: 3 });

    const variants = await context.harness.store.listVariants(presign.asset.id);
    expect(variants.map((variant) => variant.format).sort()).toEqual(['m4a', 'ogg']);
  });
});
