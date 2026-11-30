import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readFile(relative: string): string {
  return readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
}

describe('materiais de lançamento', () => {
  it('robots libera as páginas públicas e bloqueia livro, wizard e laboratórios', () => {
    const robots = readFile('public/robots.txt');

    expect(robots).toContain('Allow: /');
    expect(robots).toContain('Disallow: /a/');
    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain('Disallow: /criar');
    expect(robots).toContain('Disallow: /lab/');
    expect(robots).not.toMatch(/Disallow: \/$/m);
  });

  it('compose de produção não publica Postgres, Redis nem MinIO', () => {
    const compose = readFile('docker-compose.prod.yml');

    expect(compose).toContain('name: nosso-livro-prod');
    expect(compose).toContain("'127.0.0.1:3000:3000'");
    expect(compose).toContain('no-new-privileges:true');
    expect(compose).toContain('healthcheck');
    expect(compose).not.toContain("'5432:5432'");
    expect(compose).not.toContain("'6379:6379'");
    expect(compose).not.toContain("'9000:9000'");
  });

  it('guia e deploy existem e cobrem os caminhos críticos', () => {
    const guide = readFile('docs/guia-do-criador.md');
    const deploy = readFile('docs/deploy.md');

    expect(guide).toContain('link de edição');
    expect(guide).toContain('365 dias');
    expect(guide).toContain('exclusão definitiva');

    expect(deploy).toContain('docker-compose.prod.yml');
    expect(deploy).toContain('/ready');
    expect(deploy).toContain('migrate deploy');
    expect(deploy).toContain('backup');
  });

  it('migrações SQL não começam com BOM', () => {
    const root = new URL('../prisma/migrations/', import.meta.url);
    const migrations = readdirSync(root, { withFileTypes: true }).filter((entry) =>
      entry.isDirectory(),
    );

    expect(migrations.length).toBeGreaterThan(0);

    for (const migration of migrations) {
      const sql = readFileSync(new URL(`${migration.name}/migration.sql`, root));
      expect(sql.subarray(0, 3), migration.name).not.toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
    }
  });
});
