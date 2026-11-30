export type QueueHandler = (id: string) => Promise<void>;

/**
 * Fila em processo com concorrência limitada e deduplicação por id.
 * `drain()` existe para testes e para shutdown gracioso.
 */
export class MediaQueue {
  private pending: string[] = [];
  private known = new Set<string>();
  private running = 0;
  private idleResolvers: Array<() => void> = [];

  constructor(
    private readonly handler: QueueHandler,
    private readonly concurrency = 2,
  ) {}

  get size(): number {
    return this.pending.length + this.running;
  }

  enqueue(id: string): void {
    if (this.known.has(id)) return;
    this.known.add(id);
    this.pending.push(id);
    queueMicrotask(() => this.pump());
  }

  async drain(): Promise<void> {
    if (this.size === 0) return;
    await new Promise<void>((resolve) => this.idleResolvers.push(resolve));
  }

  private pump(): void {
    while (this.running < this.concurrency && this.pending.length > 0) {
      const id = this.pending.shift();
      if (!id) break;

      this.running += 1;
      void this.handler(id)
        .catch(() => undefined)
        .finally(() => {
          this.running -= 1;
          this.known.delete(id);
          this.pump();
          this.settle();
        });
    }

    this.settle();
  }

  private settle(): void {
    if (this.size > 0) return;
    const resolvers = this.idleResolvers;
    this.idleResolvers = [];
    for (const resolve of resolvers) resolve();
  }
}
