import type Redis from 'ioredis';
import { ConflictError } from './errors';

export interface IdempotencyStore {
  get(key: string): Promise<string | null>;
  setIfAbsent(key: string, value: string, ttlMs: number): Promise<boolean>;
  set(key: string, value: string, ttlMs: number): Promise<void>;
  del(key: string): Promise<void>;
}

export class MemoryIdempotencyStore implements IdempotencyStore {
  private entries = new Map<string, { value: string; expiresAt: number }>();

  async get(key: string): Promise<string | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry.value;
  }

  async setIfAbsent(key: string, value: string, ttlMs: number): Promise<boolean> {
    const existing = await this.get(key);
    if (existing !== null) return false;
    this.entries.set(key, { value, expiresAt: Date.now() + ttlMs });
    return true;
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    this.entries.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async del(key: string): Promise<void> {
    this.entries.delete(key);
  }
}

export class RedisIdempotencyStore implements IdempotencyStore {
  constructor(private readonly redis: Redis) {}

  get(key: string): Promise<string | null> {
    return this.redis.get(key);
  }

  async setIfAbsent(key: string, value: string, ttlMs: number): Promise<boolean> {
    const result = await this.redis.set(key, value, 'PX', ttlMs, 'NX');
    return result === 'OK';
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    await this.redis.set(key, value, 'PX', ttlMs);
  }

  async del(key: string): Promise<void> {
    await this.redis.del(key);
  }
}

/** Mantém a idempotência mesmo com Redis fora, por instância. */
export class ResilientIdempotencyStore implements IdempotencyStore {
  private readonly fallback = new MemoryIdempotencyStore();

  constructor(private readonly primary: IdempotencyStore) {}

  async get(key: string): Promise<string | null> {
    try {
      return await this.primary.get(key);
    } catch {
      return this.fallback.get(key);
    }
  }

  async setIfAbsent(key: string, value: string, ttlMs: number): Promise<boolean> {
    try {
      return await this.primary.setIfAbsent(key, value, ttlMs);
    } catch {
      return this.fallback.setIfAbsent(key, value, ttlMs);
    }
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    try {
      await this.primary.set(key, value, ttlMs);
    } catch {
      await this.fallback.set(key, value, ttlMs);
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.primary.del(key);
    } catch {
      await this.fallback.del(key);
    }
  }
}

interface StoredResult<T> {
  done: true;
  value: T;
}

interface PendingResult {
  pending: true;
}

const LOCK_TTL_MS = 30_000;
const RESULT_TTL_MS = 24 * 60 * 60 * 1000;

export async function withIdempotency<T>(
  store: IdempotencyStore,
  key: string,
  fn: () => Promise<T>,
): Promise<{ value: T; replayed: boolean }> {
  const fullKey = 'idem:' + key;
  const existing = await store.get(fullKey);

  if (existing) {
    const parsed = JSON.parse(existing) as StoredResult<T> | PendingResult;
    if ('pending' in parsed) {
      throw new ConflictError('idempotency_in_progress', 'Esta operação ainda está em andamento.');
    }
    return { value: parsed.value, replayed: true };
  }

  const locked = await store.setIfAbsent(fullKey, JSON.stringify({ pending: true }), LOCK_TTL_MS);
  if (!locked) {
    throw new ConflictError('idempotency_in_progress', 'Esta operação ainda está em andamento.');
  }

  try {
    const value = await fn();
    const stored: StoredResult<T> = { done: true, value };
    await store.set(fullKey, JSON.stringify(stored), RESULT_TTL_MS);
    return { value, replayed: false };
  } catch (error) {
    await store.del(fullKey);
    throw error;
  }
}
