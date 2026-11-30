import { describe, expect, it } from 'vitest';
import type { AppError } from '@/server/errors';
import { ReportService } from '@/server/services/report-service';
import { TEST_SECRET, createTestAlbum, makeHarness, type Harness } from './helpers';

async function capture(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
    throw new Error('esperava erro');
  } catch (error) {
    return error as AppError;
  }
}

function makeReportService(harness: Harness) {
  return new ReportService({
    store: harness.store,
    secret: TEST_SECRET,
    now: () => harness.clock.current,
  });
}

async function publish(harness: Harness) {
  const album = await createTestAlbum(harness, { title: 'Memória da casa' });
  const published = await harness.albums.publish(album.albumId, album.editToken);
  if (!published.publicToken) throw new Error('publicToken ausente');
  return { ...album, publicToken: published.publicToken };
}

describe('ReportService', () => {
  it('registra denúncia anônima em álbum publicado e audita sem dados pessoais', async () => {
    const harness = makeHarness();
    const service = makeReportService(harness);
    const album = await publish(harness);

    const report = await service.submit(album.publicToken, {
      reason: 'PRIVACY',
      details: '  A página 2 mostra meu endereço.  ',
    });

    expect(report.status).toBe('OPEN');
    expect(report.reason).toBe('PRIVACY');
    expect(report.details).toBe('A página 2 mostra meu endereço.');
    expect(report.resolvedAt).toBeNull();
    const reportAudits = harness.store.audits.filter((entry) => entry.action === 'report.create');
    expect(reportAudits).toHaveLength(1);
    expect(reportAudits[0]).toMatchObject({
      actorType: 'ANONYMOUS',
      action: 'report.create',
      entityType: 'Report',
      entityId: report.id,
      albumId: album.albumId,
    });
    expect(JSON.stringify(reportAudits[0])).not.toContain('endereço');
  });

  it('recusa token inválido, despublicado ou expirado com o mesmo 404', async () => {
    const harness = makeHarness();
    const service = makeReportService(harness);
    const album = await publish(harness);

    const invalid = await capture(service.submit('pub_token_invalido', { reason: 'OTHER' }));
    expect(invalid.status).toBe(404);

    harness.advance(31 * 24 * 60 * 60 * 1000);
    const expired = await capture(service.submit(album.publicToken, { reason: 'OTHER' }));
    expect(expired.status).toBe(404);

    const fresh = await publish(harness);
    await harness.albums.unpublish(fresh.albumId, fresh.editToken);
    const unpublished = await capture(service.submit(fresh.publicToken, { reason: 'OTHER' }));
    expect(unpublished.status).toBe(404);
  });

  it('recusa descrição acima de 2.000 caracteres', async () => {
    const harness = makeHarness();
    const service = makeReportService(harness);
    const album = await publish(harness);

    const error = await capture(
      service.submit(album.publicToken, {
        reason: 'OTHER',
        details: 'x'.repeat(2001),
      }),
    );
    expect(error.status).toBe(422);
    expect(error.code).toBe('validation_error');
  });

  it('lista denúncias com contagens apenas para o editToken correto', async () => {
    const harness = makeHarness();
    const service = makeReportService(harness);
    const album = await publish(harness);

    const first = await service.submit(album.publicToken, {
      reason: 'PRIVACY',
      details: 'Primeira',
    });
    await service.submit(album.publicToken, { reason: 'COPYRIGHT' });
    await service.resolve(album.albumId, album.editToken, first.id, {
      status: 'REVIEWING',
      resolutionNote: 'Conferindo a página.',
    });
    await service.resolve(album.albumId, album.editToken, first.id, {
      status: 'ACTIONED',
      resolutionNote: 'Página corrigida.',
    });

    const list = await service.list(album.albumId, album.editToken);
    expect(list.total).toBe(2);
    expect(list.open).toBe(1);
    expect(list.actioned).toBe(1);
    expect(list.reports[0]).not.toHaveProperty('albumId');
    expect(list.reports.find((report) => report.id === first.id)?.resolutionNote).toBe(
      'Página corrigida.',
    );

    const wrong = await capture(service.list(album.albumId, 'edt_token_errado'));
    expect(wrong.status).toBe(404);
  });

  it('move a denúncia por estados válidos, grava resolvedAt e audita a transição', async () => {
    const harness = makeHarness();
    const service = makeReportService(harness);
    const album = await publish(harness);

    const report = await service.submit(album.publicToken, { reason: 'HARASSMENT' });

    const reviewing = await service.resolve(album.albumId, album.editToken, report.id, {
      status: 'REVIEWING',
      resolutionNote: 'Falando com a família.',
    });
    expect(reviewing.status).toBe('REVIEWING');
    expect(reviewing.resolvedAt).toBeNull();

    harness.advance(60_000);
    const actioned = await service.resolve(album.albumId, album.editToken, report.id, {
      status: 'ACTIONED',
      resolutionNote: 'Livro despublicado.',
    });
    expect(actioned.status).toBe('ACTIONED');
    expect(actioned.resolutionNote).toBe('Livro despublicado.');
    expect(actioned.resolvedAt).toBe(harness.clock.current.toISOString());
    expect(harness.store.audits.some((entry) => entry.action === 'report.update')).toBe(true);
  });

  it('não reabre denúncia encerrada e não aceita transição desconhecida', async () => {
    const harness = makeHarness();
    const service = makeReportService(harness);
    const album = await publish(harness);

    const report = await service.submit(album.publicToken, { reason: 'OTHER' });
    await service.resolve(album.albumId, album.editToken, report.id, {
      status: 'DISMISSED',
    });

    const conflict = await capture(
      service.resolve(album.albumId, album.editToken, report.id, {
        status: 'REVIEWING',
      }),
    );
    expect(conflict.status).toBe(409);
    expect(conflict.code).toBe('report_already_resolved');

    const unknown = await capture(
      service.resolve(album.albumId, album.editToken, 'rpt_inexistente', {
        status: 'REVIEWING',
      }),
    );
    expect(unknown.status).toBe(404);
  });

  it('mantém a transição idempotente quando o status já é o pedido', async () => {
    const harness = makeHarness();
    const service = makeReportService(harness);
    const album = await publish(harness);

    const report = await service.submit(album.publicToken, { reason: 'OTHER' });
    const reviewing = await service.resolve(album.albumId, album.editToken, report.id, {
      status: 'REVIEWING',
    });
    const again = await service.resolve(album.albumId, album.editToken, report.id, {
      status: 'REVIEWING',
      resolutionNote: 'Não deve sobrescrever.',
    });

    expect(again).toEqual(reviewing);
  });
});
