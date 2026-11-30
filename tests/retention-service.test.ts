import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { AppError } from '@/server/errors';
import { MemoryStorage } from '@/server/media/storage';
import { RetentionService } from '@/server/services/retention-service';
import { TEST_SECRET, createTestAlbum, makeHarness, type Harness } from './helpers';

async function capture(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
    throw new Error('esperava erro');
  } catch (error) {
    return error as AppError;
  }
}

function makeRetention(
  harness: Harness,
  storage: Pick<MemoryStorage, 'delete'>,
  options: Partial<{
    albumRetentionDays: number;
    abandonedAssetHours: number;
    draftRetentionDays: number;
    reportRetentionDays: number;
  }> = {},
) {
  return new RetentionService({
    store: harness.store,
    storage,
    secret: TEST_SECRET,
    now: () => harness.clock.current,
    albumRetentionDays: options.albumRetentionDays ?? 30,
    abandonedAssetHours: options.abandonedAssetHours ?? 24,
    draftRetentionDays: options.draftRetentionDays ?? 30,
    reportRetentionDays: options.reportRetentionDays ?? 180,
  });
}

/** O MemoryStore usa o relógio real para createdAt; alinhamos o clock do teste. */
function currentHarness(): Harness {
  return makeHarness(new Date().toISOString());
}

async function addAsset(
  harness: Harness,
  storage: MemoryStorage,
  albumId: string | null,
  options: { status?: 'PENDING' | 'READY' | 'FAILED'; variant?: boolean; clip?: boolean } = {},
) {
  const asset = await harness.store.createAsset({
    albumId,
    kind: options.clip ? 'AUDIO' : 'IMAGE',
    bucket: 'livro',
    storageKey: `originals/${randomUUID()}`,
    originalName: 'foto.jpg',
    mime: options.clip ? 'audio/mp4' : 'image/jpeg',
    bytes: 100,
  });

  await storage.put(asset.storageKey, Buffer.from('original'), 'application/octet-stream');

  if (options.status) {
    await harness.store.updateAsset(asset.id, { status: options.status });
  }

  if (options.variant !== false) {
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
    await storage.put(key, Buffer.from('variant'), 'image/webp');
  }

  return asset;
}

describe('RetentionService', () => {
  it('planeja e purga álbum apagado com fotos, variantes e clipes', async () => {
    const harness = currentHarness();
    const storage = new MemoryStorage();
    const retention = makeRetention(harness, storage);
    const album = await createTestAlbum(harness, { title: 'Para apagar' });
    await addAsset(harness, storage, album.albumId, { status: 'READY' });

    const clipKey = `clips/${randomUUID()}.m4a`;
    await storage.put(clipKey, Buffer.from('clip'), 'audio/mp4');
    await harness.store.createAlbumTrack({
      albumId: album.albumId,
      title: 'Faixa',
      artist: 'Nós',
      license: 'CC BY',
      clipKey,
      order: 0,
      startMs: 0,
      endMs: 30_000,
    });

    await harness.albums.remove(album.albumId, album.editToken);
    harness.advance(31 * 24 * 60 * 60 * 1000);

    const plan = await retention.plan();
    expect(plan.albums).toHaveLength(1);
    expect(plan.albums[0]).toMatchObject({
      id: album.albumId,
      slug: album.slug,
      assets: 1,
      variants: 1,
      clips: 1,
      storageObjects: 3,
    });

    const dry = await retention.run({ dryRun: true });
    expect(dry.dryRun).toBe(true);
    expect(dry.purgedAlbums).toBe(0);
    expect(await harness.store.findAlbumById(album.albumId)).not.toBeNull();
    expect(storage.objects.size).toBe(3);

    const report = await retention.run();
    expect(report.purgedAlbums).toBe(1);
    expect(report.deletedObjects).toBe(3);
    expect(report.warnings).toEqual([]);
    expect(await harness.store.findAlbumById(album.albumId)).toBeNull();
    expect(storage.objects.size).toBe(0);
    expect(harness.store.audits.some((entry) => entry.action === 'album.purge')).toBe(true);
    const purgeAudit = harness.store.audits.find((entry) => entry.action === 'album.purge');
    expect(purgeAudit?.albumId).toBeNull();
    expect(purgeAudit?.metadata).toMatchObject({ slug: album.slug, objects: 3 });
    expect(harness.store.audits.some((entry) => entry.action === 'retention.run')).toBe(true);
  });

  it('limpa assets pendentes, falhos e órfãos, mas preserva assets prontos de álbum ativo', async () => {
    const harness = currentHarness();
    const storage = new MemoryStorage();
    const retention = makeRetention(harness, storage);
    const album = await createTestAlbum(harness, { title: 'Ativo' });

    const pending = await addAsset(harness, storage, album.albumId, { status: 'PENDING' });
    const failed = await addAsset(harness, storage, album.albumId, { status: 'FAILED' });
    const ready = await addAsset(harness, storage, album.albumId, { status: 'READY' });
    const orphan = await addAsset(harness, storage, null, { status: 'READY' });

    harness.advance(25 * 60 * 60 * 1000);
    const plan = await retention.plan();
    expect(plan.assets.map((asset) => asset.id).sort()).toEqual(
      [pending.id, failed.id, orphan.id].sort(),
    );
    expect(plan.assets.every((asset) => asset.storageObjects === 2)).toBe(true);

    const report = await retention.run();
    expect(report.purgedAssets).toBe(3);
    expect(report.deletedObjects).toBe(6);
    expect(await harness.store.findAsset(pending.id)).toBeNull();
    expect(await harness.store.findAsset(failed.id)).toBeNull();
    expect(await harness.store.findAsset(orphan.id)).toBeNull();
    expect(await harness.store.findAsset(ready.id)).not.toBeNull();
    expect(report.warnings).toEqual([]);
  });

  it('remove rascunhos vencidos e denúncias encerradas antigas', async () => {
    const harness = currentHarness();
    const storage = new MemoryStorage();
    const retention = makeRetention(harness, storage);
    const album = await createTestAlbum(harness, { title: 'Histórico' });

    await harness.store.createDraft({
      cookieHash: 'hash-antigo',
      payload: {},
      expiresAt: new Date(harness.clock.current.getTime() - 31 * 24 * 60 * 60 * 1000),
    });
    const report = await harness.store.createReport({
      albumId: album.albumId,
      reason: 'OTHER',
      details: 'Antiga',
    });
    await harness.store.updateReport(album.albumId, report.id, {
      status: 'DISMISSED',
      resolvedAt: harness.clock.current,
    });
    const open = await harness.store.createReport({
      albumId: album.albumId,
      reason: 'PRIVACY',
    });

    harness.advance(181 * 24 * 60 * 60 * 1000);
    const reportRun = await retention.run();

    expect(reportRun.deletedDrafts).toBe(1);
    expect(reportRun.deletedReports).toBe(1);
    expect(await harness.store.listReports(album.albumId)).toHaveLength(1);
    expect((await harness.store.listReports(album.albumId))[0]?.id).toBe(open.id);
  });

  it('não falha a purga quando o storage recusa um objeto; registra aviso', async () => {
    const harness = currentHarness();
    const storage = new MemoryStorage();
    const album = await createTestAlbum(harness, { title: 'Storage fora' });
    await addAsset(harness, storage, album.albumId, { status: 'READY' });
    await harness.albums.remove(album.albumId, album.editToken);
    harness.advance(31 * 24 * 60 * 60 * 1000);

    const failing = makeRetention(harness, {
      delete: async () => {
        throw new Error('storage offline');
      },
    });
    const report = await failing.run();

    expect(report.purgedAlbums).toBe(1);
    expect(report.warnings[0]?.code).toBe('storage_delete_failed');
    expect(await harness.store.findAlbumById(album.albumId)).toBeNull();
  });

  it('exclui definitivamente por pedido do criador e exige o slug exato', async () => {
    const harness = currentHarness();
    const storage = new MemoryStorage();
    const retention = makeRetention(harness, storage);
    const album = await createTestAlbum(harness, { title: 'Agora' });
    await addAsset(harness, storage, album.albumId, { status: 'READY' });

    const wrong = await capture(retention.purgeNow(album.albumId, album.editToken, 'slug-errado'));
    expect(wrong.status).toBe(422);
    expect(await harness.store.findAlbumById(album.albumId)).not.toBeNull();

    const invalidToken = await capture(retention.purgeNow(album.albumId, 'edt_errado', album.slug));
    expect(invalidToken.status).toBe(404);

    const result = await retention.purgeNow(album.albumId, album.editToken, album.slug);
    expect(result.deletedObjects).toBe(2);
    expect(result.warnings).toEqual([]);
    expect(await harness.store.findAlbumById(album.albumId)).toBeNull();
    expect(storage.objects.size).toBe(0);
  });
});
