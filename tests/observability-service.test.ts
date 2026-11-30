import { describe, expect, it } from 'vitest';
import type { AppError } from '@/server/errors';
import { ObservabilityService } from '@/server/services/observability-service';
import { TEST_SECRET, createTestAlbum, makeHarness } from './helpers';

async function capture(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
    throw new Error('esperava erro');
  } catch (error) {
    return error as AppError;
  }
}

function makeObservability(
  harness: ReturnType<typeof makeHarness>,
  options: { maintenanceEnabled?: boolean } = {},
) {
  return new ObservabilityService({
    store: harness.store,
    secret: TEST_SECRET,
    retention: {
      albumRetentionDays: 30,
      abandonedAssetHours: 24,
      draftRetentionDays: 30,
      reportRetentionDays: 180,
    },
    maintenanceEnabled: options.maintenanceEnabled ?? true,
    now: () => harness.clock.current,
    startedAt: new Date(harness.clock.current.getTime() - 90_000),
  });
}

describe('ObservabilityService', () => {
  it('retrata contagens, auditoria recente e configuração de retenção', async () => {
    const harness = makeHarness();
    const service = makeObservability(harness);
    const album = await createTestAlbum(harness, { title: 'Observado' });
    await harness.albums.publish(album.albumId, album.editToken);
    await harness.store.createReport({ albumId: album.albumId, reason: 'OTHER' });

    const snapshot = await service.snapshot();

    expect(snapshot.service).toBe('nosso-livro');
    expect(snapshot.uptimeSeconds).toBe(90);
    expect(snapshot.maintenanceEnabled).toBe(true);
    expect(snapshot.retention.albumRetentionDays).toBe(30);
    expect(snapshot.albums.total).toBe(1);
    expect(snapshot.albums.byStatus.PUBLISHED).toBe(1);
    expect(snapshot.reports.total).toBe(1);
    expect(snapshot.reports.byStatus.OPEN).toBe(1);
    expect(snapshot.audit.entries).toBe(2);
    expect(snapshot.audit.latestAt).not.toBeNull();
  });

  it('devolve auditoria recente global e por álbum, sem aceitar token errado', async () => {
    const harness = makeHarness();
    const service = makeObservability(harness);
    const album = await createTestAlbum(harness, { title: 'Auditado' });
    await harness.albums.publish(album.albumId, album.editToken);
    await harness.store.appendAudit({
      actorType: 'SYSTEM',
      albumId: null,
      action: 'retention.run',
      entityType: 'System',
      entityId: 'retention',
    });

    const overview = await service.overview(10);
    expect(overview.snapshot.albums.total).toBe(1);
    expect(overview.audit.length).toBe(3);
    expect(overview.audit.map((entry) => entry.action)).toEqual(
      expect.arrayContaining(['album.create', 'album.publish', 'retention.run']),
    );

    const albumAudit = await service.albumAudit(album.albumId, album.editToken);
    expect(albumAudit.albumId).toBe(album.albumId);
    expect(albumAudit.audit).toHaveLength(2);
    expect(albumAudit.audit.map((entry) => entry.action)).toEqual(
      expect.arrayContaining(['album.create', 'album.publish']),
    );

    const wrong = await capture(service.albumAudit(album.albumId, 'edt_token_errado'));
    expect(wrong.status).toBe(404);
  });

  it('sinaliza manutenção desativada sem esconder o retrato', async () => {
    const harness = makeHarness();
    const service = makeObservability(harness, { maintenanceEnabled: false });
    const snapshot = await service.snapshot();
    expect(snapshot.maintenanceEnabled).toBe(false);
    expect(snapshot.environment).toBe(process.env.NODE_ENV ?? 'test');
  });
});
