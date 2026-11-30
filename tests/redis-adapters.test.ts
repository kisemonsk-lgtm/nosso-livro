import type Redis from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import {
  RedisIdempotencyStore,
  ResilientIdempotencyStore,
  type IdempotencyStore,
} from '@/server/idempotency';
import { RedisRateLimiter } from '@/server/rate-limit';

function fakeRedis(overrides: Record<string, unknown>): Redis {
  return overrides as unknown as Redis;
}

describe('RedisRateLimiter', () => {
  it('lê contagem e TTL do Lua', async () => {
    const evalMock = vi.fn().mockResolvedValue([2, 4_500]);
    const limiter = new RedisRateLimiter(fakeRedis({ eval: evalMock }));

    const result = await limiter.consume('rl:x', 5, 60_000);

    expect(evalMock).toHaveBeenCalledOnce();
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(3);
    expect(result.resetAt).toBeGreaterThan(Date.now());
  });

  it('bloqueia quando a contagem passa do limite', async () => {
    const limiter = new RedisRateLimiter(
      fakeRedis({ eval: vi.fn().mockResolvedValue([6, 1_000]) }),
    );
    expect((await limiter.consume('rl:x', 5, 60_000)).allowed).toBe(false);
  });
});

describe('RedisIdempotencyStore', () => {
  it('usa SET NX com TTL', async () => {
    const set = vi.fn().mockResolvedValue('OK');
    const store = new RedisIdempotencyStore(fakeRedis({ set }));

    expect(await store.setIfAbsent('k', 'v', 1_000)).toBe(true);
    expect(set).toHaveBeenCalledWith('k', 'v', 'PX', 1_000, 'NX');
  });

  it('get, set e del delegam ao Redis', async () => {
    const get = vi.fn().mockResolvedValue('valor');
    const set = vi.fn().mockResolvedValue('OK');
    const del = vi.fn().mockResolvedValue(1);
    const store = new RedisIdempotencyStore(fakeRedis({ get, set, del }));

    expect(await store.get('k')).toBe('valor');
    await store.set('k', 'v', 10);
    expect(set).toHaveBeenCalledWith('k', 'v', 'PX', 10);
    await store.del('k');
    expect(del).toHaveBeenCalledWith('k');
  });
});

describe('ResilientIdempotencyStore', () => {
  it('cai para memória quando o primário falha', async () => {
    const broken: IdempotencyStore = {
      get: async () => {
        throw new Error('fora');
      },
      setIfAbsent: async () => {
        throw new Error('fora');
      },
      set: async () => {
        throw new Error('fora');
      },
      del: async () => {
        throw new Error('fora');
      },
    };

    const store = new ResilientIdempotencyStore(broken);
    expect(await store.setIfAbsent('k', 'v', 1_000)).toBe(true);
    expect(await store.get('k')).toBe('v');
    await store.del('k');
    expect(await store.get('k')).toBeNull();
  });
});
