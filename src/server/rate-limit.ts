import type Redis from 'ioredis';
import { TooManyRequestsError } from './errors';
import { clientKey } from './http';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export interface RateLimiter {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
}

export class MemoryRateLimiter implements RateLimiter {
  private buckets = new Map<string, { count: number; resetAt: number }>();

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      const bucket = { count: 1, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
      this.sweep(now);
      return { allowed: limit >= 1, remaining: Math.max(0, limit - 1), resetAt: bucket.resetAt };
    }

    existing.count += 1;
    return {
      allowed: existing.count <= limit,
      remaining: Math.max(0, limit - existing.count),
      resetAt: existing.resetAt,
    };
  }

  private sweep(now: number): void {
    if (this.buckets.size < 5_000) return;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}

const FIXED_WINDOW_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
return { current, ttl }
`;

export class RedisRateLimiter implements RateLimiter {
  constructor(private readonly redis: Redis) {}

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const [countRaw, ttlRaw] = (await this.redis.eval(
      FIXED_WINDOW_LUA,
      1,
      key,
      String(windowMs),
    )) as [number, number];

    const count = Number(countRaw);
    const ttl = Math.max(0, Number(ttlRaw));

    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAt: Date.now() + ttl,
    };
  }
}

/**
 * Se o Redis cair, o limite continua valendo por instância. É melhor degradar
 * a precisão do que deixar a API aberta.
 */
export class ResilientRateLimiter implements RateLimiter {
  private readonly fallback = new MemoryRateLimiter();

  constructor(private readonly primary: RateLimiter) {}

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    try {
      return await this.primary.consume(key, limit, windowMs);
    } catch {
      return this.fallback.consume(key, limit, windowMs);
    }
  }
}

export async function enforceRateLimit(
  limiter: RateLimiter,
  request: Request,
  secret: string,
  bucket: string,
  limit: number,
  windowMs: number,
): Promise<void> {
  const key = `rl:${bucket}:${clientKey(request, secret)}`;
  const result = await limiter.consume(key, limit, windowMs);

  if (!result.allowed) {
    throw new TooManyRequestsError((result.resetAt - Date.now()) / 1000);
  }
}
