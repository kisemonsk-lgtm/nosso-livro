import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from '@/server/openapi';

describe('OpenAPI', () => {
  const document = buildOpenApiDocument('https://livro.test/');

  it('é serializável e aponta para a URL pública', () => {
    const json = JSON.stringify(document);
    expect(json.length).toBeGreaterThan(1_000);
    expect(document.openapi).toBe('3.1.0');
    expect(document.servers).toEqual([{ url: 'https://livro.test' }]);
  });

  it('não vaza $schema do conversor Zod', () => {
    expect(JSON.stringify(document)).not.toContain('"$schema"');
  });

  it('cobre os endpoints das etapas 1 e 2', () => {
    const paths = document.paths as Record<string, Record<string, unknown>>;
    const expected = [
      '/api/v1/albums',
      '/api/v1/albums/{id}',
      '/api/v1/albums/{id}/publish',
      '/api/v1/albums/{id}/unpublish',
      '/api/v1/albums/{id}/people',
      '/api/v1/albums/{id}/spreads',
      '/api/v1/albums/{id}/spreads/reorder',
      '/api/v1/albums/{id}/letters',
      '/api/v1/albums/{id}/book',
      '/api/v1/albums/{id}/book/compose',
      '/api/v1/albums/{id}/retrospective',
      '/api/v1/albums/{id}/writing',
      '/api/v1/albums/{id}/wizard',
      '/api/v1/albums/{id}/wizard/complete',
      '/api/v1/albums/{id}/publication',
      '/api/v1/albums/{id}/publish/rotate',
      '/api/v1/albums/{id}/export',
      '/api/v1/albums/{id}/export/archive',
      '/api/v1/albums/{id}/reports',
      '/api/v1/albums/{id}/reports/{reportId}',
      '/api/v1/albums/{id}/audit',
      '/api/v1/albums/{id}/purge',
      '/api/v1/maintenance/retention',
      '/api/v1/maintenance/observability',
      '/api/v1/publications/{token}',
      '/api/v1/publications/{token}/report',
      '/api/v1/music',
      '/api/v1/albums/{id}/music',
      '/api/v1/albums/{id}/music/reorder',
      '/api/v1/albums/{id}/music/{albumTrackId}',
      '/api/v1/albums/{id}/assets',
      '/api/v1/assets/presign',
      '/api/v1/assets/{assetId}',
      '/api/v1/assets/{assetId}/commit',
      '/api/v1/assets/{assetId}/retry',
      '/api/v1/draft',
      '/api/v1/public/{token}',
    ];

    for (const path of expected) {
      expect(paths[path], path).toBeTruthy();
    }
  });

  it('documenta o contrato de presign de mídia', () => {
    const paths = document.paths as Record<string, { post?: { requestBody?: unknown } }>;
    const body = paths['/api/v1/assets/presign']?.post?.requestBody;
    expect(JSON.stringify(body)).toContain('albumId');
    expect(JSON.stringify(body)).toContain('bytes');
  });

  it('documenta a composição do livro', () => {
    const paths = document.paths as Record<string, { post?: { requestBody?: unknown } }>;
    const body = paths['/api/v1/albums/{id}/book/compose']?.post?.requestBody;
    expect(JSON.stringify(body)).toContain('seed');
    expect(JSON.stringify(body)).toContain('replace');
    expect(JSON.stringify(body)).toContain('maxSpreads');
  });

  it('documenta a trilha e o upload de música', () => {
    const paths = document.paths as Record<string, { post?: { requestBody?: unknown } }>;
    const body = paths['/api/v1/albums/{id}/music']?.post?.requestBody;
    const json = JSON.stringify(body);
    expect(json).toContain('trackId');
    expect(json).toContain('assetId');
    expect(json).toContain('rightsConfirmed');
    expect(json).toContain('endMs');
  });

  it('documenta a escrita assistida', () => {
    const paths = document.paths as Record<string, { post?: { requestBody?: unknown } }>;
    const body = paths['/api/v1/albums/{id}/writing']?.post?.requestBody;
    const json = JSON.stringify(body);
    expect(json).toContain('notes');
    expect(json).toContain('recipient');
    expect(json).toContain('tone');
    expect(json).toContain('length');
  });

  it('documenta o wizard e a conclusão', () => {
    const paths = document.paths as Record<string, { get?: unknown; post?: unknown }>;
    expect(paths['/api/v1/albums/{id}/wizard']?.get).toBeTruthy();
    expect(paths['/api/v1/albums/{id}/wizard/complete']?.post).toBeTruthy();
    const tags = document.tags as Array<{ name: string }>;
    expect(tags.some((tag) => tag.name === 'Wizard')).toBe(true);
  });

  it('documenta a publicação, a rotação e a leitura pública', () => {
    const paths = document.paths as Record<string, { get?: unknown; post?: unknown }>;
    expect(paths['/api/v1/albums/{id}/publication']?.get).toBeTruthy();
    expect(paths['/api/v1/albums/{id}/publish/rotate']?.post).toBeTruthy();
    expect(paths['/api/v1/publications/{token}']?.get).toBeTruthy();
    const tags = document.tags as Array<{ name: string }>;
    expect(tags.some((tag) => tag.name === 'Publicação')).toBe(true);
  });

  it('documenta a exportação e o arquivo ZIP', () => {
    const paths = document.paths as Record<
      string,
      { get?: { responses?: Record<string, unknown> } }
    >;
    expect(paths['/api/v1/albums/{id}/export']?.get).toBeTruthy();
    const archive = paths['/api/v1/albums/{id}/export/archive']?.get;
    expect(archive).toBeTruthy();
    expect(JSON.stringify(archive?.responses)).toContain('application/zip');
    const tags = document.tags as Array<{ name: string }>;
    expect(tags.some((tag) => tag.name === 'Exportação')).toBe(true);
  });

  it('documenta a confiança, denúncia e retenção', () => {
    const paths = document.paths as Record<
      string,
      { get?: { parameters?: unknown }; post?: { requestBody?: unknown }; patch?: unknown }
    >;
    expect(paths['/api/v1/publications/{token}/report']?.post).toBeTruthy();
    expect(paths['/api/v1/albums/{id}/reports']?.get).toBeTruthy();
    expect(paths['/api/v1/albums/{id}/reports/{reportId}']?.patch).toBeTruthy();
    expect(paths['/api/v1/albums/{id}/audit']?.get).toBeTruthy();
    expect(paths['/api/v1/albums/{id}/purge']?.post).toBeTruthy();
    expect(paths['/api/v1/maintenance/retention']?.get).toBeTruthy();
    expect(paths['/api/v1/maintenance/retention']?.post).toBeTruthy();
    expect(paths['/api/v1/maintenance/observability']?.get).toBeTruthy();

    const reportBody = JSON.stringify(
      paths['/api/v1/publications/{token}/report']?.post?.requestBody,
    );
    expect(reportBody).toContain('reason');
    expect(reportBody).toContain('details');

    const retentionParams = JSON.stringify(paths['/api/v1/maintenance/retention']?.get?.parameters);
    expect(retentionParams).toContain('x-maintenance-key');

    const tags = document.tags as Array<{ name: string }>;
    expect(tags.some((tag) => tag.name === 'Confiança')).toBe(true);
  });

  it('descreve o corpo de criação do álbum', () => {
    const paths = document.paths as Record<string, { post?: { requestBody?: unknown } }>;
    const body = paths['/api/v1/albums']?.post?.requestBody;
    expect(JSON.stringify(body)).toContain('themeKey');
  });

  it('declara segurança por bearer e cookie', () => {
    const components = document.components as {
      securitySchemes: Record<string, { type: string }>;
    };
    expect(components.securitySchemes.bearerAuth?.type).toBe('http');
    expect(components.securitySchemes.cookieAuth?.type).toBe('apiKey');
  });
});
