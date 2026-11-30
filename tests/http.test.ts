import { describe, expect, it, vi } from 'vitest';
import {
  bearerToken,
  clientKey,
  errorResponse,
  idempotencyKey,
  notFoundResponse,
  readValidated,
  serializeCookie,
} from '@/server/http';
import { NotFoundError, ConflictError, TooManyRequestsError } from '@/server/errors';
import { albumCreateSchema } from '@/server/schemas';

describe('respostas de erro', () => {
  it('404 é idêntico em corpo e status', async () => {
    const direct = await notFoundResponse().json();
    const mapped = await errorResponse(new NotFoundError()).json();

    expect(mapped).toEqual(direct);
    expect(mapped).toEqual({ error: 'not_found', message: 'Não encontrado.' });
  });

  it('429 inclui Retry-After', () => {
    const response = errorResponse(new TooManyRequestsError(2.2));
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('3');
  });

  it('409 inclui os detalhes de bloqueio do wizard', async () => {
    const response = errorResponse(
      new ConflictError('wizard_incomplete', 'Faltam passos.', {
        blockers: [{ code: 'missing_title', step: 'story' }],
      }),
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      error: 'wizard_incomplete',
      message: 'Faltam passos.',
      details: { blockers: [{ code: 'missing_title', step: 'story' }] },
    });
  });

  it('erro desconhecido vira 500 genérico e loga', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = errorResponse(new Error('segredo interno'));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ error: 'internal_error', message: 'Erro interno. Tente de novo.' });
    expect(JSON.stringify(body)).not.toContain('segredo');
    spy.mockRestore();
  });
});

describe('readValidated', () => {
  it('aceita corpo válido', async () => {
    const request = new Request('http://localhost/api', {
      method: 'POST',
      body: JSON.stringify({ title: 'Nosso' }),
      headers: { 'content-type': 'application/json' },
    });

    const parsed = await readValidated(request, albumCreateSchema);
    expect(parsed.title).toBe('Nosso');
    expect(parsed.themeKey).toBe('papel');
  });

  it('rejeita JSON inválido com 422', async () => {
    const request = new Request('http://localhost/api', {
      method: 'POST',
      body: '{quebrado',
    });

    await expect(readValidated(request, albumCreateSchema)).rejects.toMatchObject({
      status: 422,
    });
  });

  it('rejeita campo desconhecido com detalhe por caminho', async () => {
    const request = new Request('http://localhost/api', {
      method: 'POST',
      body: JSON.stringify({ title: 'X', evil: 1 }),
    });

    try {
      await readValidated(request, albumCreateSchema);
      expect.unreachable('deveria falhar');
    } catch (error) {
      expect(error).toMatchObject({ status: 422 });
      expect(JSON.stringify((error as { details: unknown }).details)).toContain('evil');
    }
  });
});

describe('headers e cookies', () => {
  it('lê Bearer com qualquer caixa do esquema', () => {
    const request = new Request('http://localhost', {
      headers: { authorization: 'bEaReR token-123' },
    });
    expect(bearerToken(request)).toBe('token-123');
  });

  it('rejeita esquema errado ou token vazio', () => {
    expect(
      bearerToken(new Request('http://localhost', { headers: { authorization: 'Basic abc' } })),
    ).toBeNull();
    expect(
      bearerToken(new Request('http://localhost', { headers: { authorization: 'Bearer ' } })),
    ).toBeNull();
  });

  it('serializa cookie com HttpOnly, SameSite e Secure', () => {
    const cookie = serializeCookie({
      name: 'livro_draft',
      value: 'drf_abc',
      maxAgeSeconds: 60,
      secure: true,
    });

    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('Max-Age=60');
    expect(cookie).toContain('Path=/');
  });

  it('clientKey é estável e não guarda o IP cru', () => {
    const a = clientKey(
      new Request('http://localhost', { headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' } }),
      'secret',
    );
    const b = clientKey(
      new Request('http://localhost', { headers: { 'x-forwarded-for': '203.0.113.9' } }),
      'secret',
    );
    const other = clientKey(
      new Request('http://localhost', { headers: { 'x-forwarded-for': '203.0.113.10' } }),
      'secret',
    );

    expect(a).toBe(b);
    expect(a).not.toBe(other);
    expect(a).not.toContain('203.0.113.9');
  });

  it('valida tamanho da Idempotency-Key', () => {
    const short = new Request('http://localhost', { headers: { 'idempotency-key': 'abc' } });
    expect(() => idempotencyKey(short)).toThrow();

    const ok = new Request('http://localhost', {
      headers: { 'idempotency-key': 'chave-valida-123' },
    });
    expect(idempotencyKey(ok)).toBe('chave-valida-123');
  });
});
