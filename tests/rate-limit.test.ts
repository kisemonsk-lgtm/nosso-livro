import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MemoryRateLimiter,
  ResilientRateLimiter,
  enforceRateLimit,
  type RateLimiter,
} from '@/server/rate-limit';
import { TooManyRequestsError } from '@/server/errors';

afterEach(() => {
  vi.useRealTimers();
});

describe('MemoryRateLimiter', () => {
  it('permite até o limite e bloqueia depois', async () => {
    const limiter = new MemoryRateLimiter();

    const first = await limiter.consume('k', 2, 1_000);
    const second = await limiter.consume('k', 2, 1_000);
    const third = await limiter.consume('k', 2, 1_000);

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.allowed).toBe(false);
  });

  it('reinicia depois da janela', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const limiter = new MemoryRateLimiter();

    await limiter.consume('k', 1, 1_000);
    expect((await limiter.consume('k', 1, 1_000)).allowed).toBe(false);

    vi.setSystemTime(new Date('2026-01-01T00:00:01.100Z'));
    expect((await limiter.consume('k', 1, 1_000)).allowed).toBe(true);
  });

  it('isola chaves diferentes', async () => {
    const limiter = new MemoryRateLimiter();
    await limiter.consume('a', 1, 1_000);
    expect((await limiter.consume('b', 1, 1_000)).allowed).toBe(true);
  });
});

describe('ResilientRateLimiter', () => {
  it('usa o fallback quando o primário falha', async () => {
    const broken: RateLimiter = {
      consume: async () => {
        throw new Error('redis fora');
      },
    };
    const limiter = new ResilientRateLimiter(broken);

    const result = await limiter.consume('k', 1, 1_000);
    expect(result.allowed).toBe(true);
    expect((await limiter.consume('k', 1, 1_000)).allowed).toBe(false);
  });
});

describe('enforceRateLimit', () => {
  it('lança 429 com Retry-After calculado', async () => {
    const limiter = new MemoryRateLimiter();
    const request = new Request('http://localhost/api', {
      headers: { 'x-forwarded-for': '203.0.113.9' },
    });

    await enforceRateLimit(limiter, request, 'secret', 'test', 1, 60_000);

    try {
      await enforceRateLimit(limiter, request, 'secret', 'test', 1, 60_000);
      expect.unreachable('deveria ter bloqueado');
    } catch (error) {
      expect(error).toBeInstanceOf(TooManyRequestsError);
      expect((error as TooManyRequestsError).status).toBe(429);
      expect((error as TooManyRequestsError).retryAfterSeconds).toBeGreaterThan(0);
    }
  });
});
