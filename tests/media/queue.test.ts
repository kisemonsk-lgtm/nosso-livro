import { describe, expect, it } from 'vitest';
import { MediaQueue } from '@/server/media/queue';

describe('MediaQueue', () => {
  it('processa tudo e resolve o drain', async () => {
    const seen: string[] = [];
    const queue = new MediaQueue(async (id) => {
      seen.push(id);
    }, 2);

    queue.enqueue('a');
    queue.enqueue('b');
    queue.enqueue('c');
    await queue.drain();

    expect(seen.sort()).toEqual(['a', 'b', 'c']);
    expect(queue.size).toBe(0);
  });

  it('deduplica o mesmo id', async () => {
    let calls = 0;
    const queue = new MediaQueue(async () => {
      calls += 1;
    }, 1);

    queue.enqueue('a');
    queue.enqueue('a');
    queue.enqueue('a');
    await queue.drain();

    expect(calls).toBe(1);
  });

  it('respeita a concorrência máxima', async () => {
    let active = 0;
    let peak = 0;
    const queue = new MediaQueue(async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 10));
      active -= 1;
    }, 2);

    for (const id of ['a', 'b', 'c', 'd', 'e']) queue.enqueue(id);
    await queue.drain();

    expect(peak).toBe(2);
  });

  it('não trava quando o handler falha', async () => {
    const queue = new MediaQueue(async (id) => {
      if (id === 'ruim') throw new Error('boom');
    }, 2);

    queue.enqueue('ruim');
    queue.enqueue('bom');
    await queue.drain();

    expect(queue.size).toBe(0);
  });
});
