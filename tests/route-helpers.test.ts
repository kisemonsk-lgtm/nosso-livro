import { describe, expect, it, vi } from 'vitest';
import type { ServerEnv } from '@/lib/env';
import {
  LIMITS,
  api,
  attachDraftCookie,
  draftCookie,
  draftHash,
  editToken,
  ipScope,
  requireMaintenanceAccess,
} from '@/server/route-helpers';
import { jsonResponse } from '@/server/http';

const env = {
  APP_SECRET: 'test-secret-0000000000000000000000000000',
  DRAFT_COOKIE_NAME: 'livro_draft',
  DRAFT_TOKEN_TTL_DAYS: 30,
  NODE_ENV: 'test',
} as ServerEnv;

describe('route helpers', () => {
  it('api devolve a resposta e traduz erro conhecido', async () => {
    const ok = await api(async () => jsonResponse({ ok: true }));
    expect(ok.status).toBe(200);

    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failed = await api(async () => {
      throw new Error('boom');
    });
    spy.mockRestore();

    expect(failed.status).toBe(500);
  });

  it('lê cookie de rascunho e gera hash estável', () => {
    const request = new Request('http://localhost', {
      headers: { cookie: 'outro=1; livro_draft=drf_abc' },
    });

    expect(draftCookie(request, env)).toBe('drf_abc');
    expect(draftHash(request, env)).toBe(draftHash(request, env));
    expect(draftHash(request, env)).not.toBe('drf_abc');
    expect(draftHash(new Request('http://localhost'), env)).toBeNull();
  });

  it('anexa Set-Cookie com atributos seguros', () => {
    const response = attachDraftCookie(jsonResponse({ ok: true }), env, 'drf_abc');
    const cookie = response.headers.get('set-cookie') ?? '';

    expect(cookie).toContain('livro_draft=drf_abc');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).not.toContain('Secure');
  });

  it('marca Secure em produção', () => {
    const response = attachDraftCookie(
      jsonResponse({ ok: true }),
      { ...env, NODE_ENV: 'production' },
      'drf_abc',
    );
    expect(response.headers.get('set-cookie')).toContain('Secure');
  });

  it('extrai bearer e escopo de IP', () => {
    const request = new Request('http://localhost', {
      headers: { authorization: 'Bearer edt_abc', 'x-forwarded-for': '198.51.100.7' },
    });

    expect(editToken(request)).toBe('edt_abc');
    expect(ipScope(request, env)).toBe(ipScope(request, env));
    expect(ipScope(request, env)).not.toContain('198.51.100.7');
  });

  it('limites são números positivos', () => {
    for (const value of Object.values(LIMITS)) {
      expect(value.limit).toBeGreaterThan(0);
      expect(value.windowMs).toBeGreaterThan(0);
    }
  });

  it('protege manutenção com segredo separado e nega quando desativada', () => {
    const configured = {
      ...env,
      MAINTENANCE_SECRET: 'maintenance-secret-000000000000000000',
    } as ServerEnv;

    expect(() => requireMaintenanceAccess(new Request('http://localhost'), env)).toThrowError(
      /Manutenção desativada/,
    );

    expect(() =>
      requireMaintenanceAccess(
        new Request('http://localhost', {
          headers: { 'x-maintenance-key': 'chave-errada' },
        }),
        configured,
      ),
    ).toThrowError(/Não encontrado/);

    expect(() =>
      requireMaintenanceAccess(
        new Request('http://localhost', {
          headers: { 'x-maintenance-key': configured.MAINTENANCE_SECRET ?? '' },
        }),
        configured,
      ),
    ).not.toThrow();
  });
});
