import { describe, expect, it, vi } from 'vitest';
import { MemoryIdempotencyStore, withIdempotency } from '@/server/idempotency';
import { ConflictError } from '@/server/errors';

describe('withIdempotency', () => {
  it('executa uma vez e devolve o mesmo resultado no replay', async () => {
    const store = new MemoryIdempotencyStore();
    const fn = vi.fn(async () => ({ id: 'abc', value: 42 }));

    const first = await withIdempotency(store, 'scope:key-1', fn);
    const second = await withIdempotency(store, 'scope:key-1', fn);

    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.value).toEqual(first.value);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('rejeita concorrência com a mesma chave', async () => {
    const store = new MemoryIdempotencyStore();
    await store.setIfAbsent('idem:s:k', JSON.stringify({ pending: true }), 30_000);

    await expect(withIdempotency(store, 's:k', async () => 'x')).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it('libera a chave quando a operação falha', async () => {
    const store = new MemoryIdempotencyStore();
    const failing = vi.fn(async () => {
      throw new Error('boom');
    });

    await expect(withIdempotency(store, 's:k', failing)).rejects.toThrow('boom');

    const ok = await withIdempotency(store, 's:k', async () => 'recuperado');
    expect(ok.value).toBe('recuperado');
    expect(ok.replayed).toBe(false);
  });

  it('isola escopos diferentes', async () => {
    const store = new MemoryIdempotencyStore();
    const a = await withIdempotency(store, 'a:k', async () => 1);
    const b = await withIdempotency(store, 'b:k', async () => 2);

    expect(a.value).toBe(1);
    expect(b.value).toBe(2);
    expect(b.replayed).toBe(false);
  });
});
