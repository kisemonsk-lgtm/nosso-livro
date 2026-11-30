import { describe, expect, it, vi } from 'vitest';
import { checkReadiness, livenessPayload } from '@/lib/health';

describe('livenessPayload', () => {
  it('responde ok com versão e uptime', () => {
    const now = new Date('2026-01-02T03:04:05.000Z');
    const payload = livenessPayload(now);

    expect(payload.ok).toBe(true);
    expect(payload.timestamp).toBe('2026-01-02T03:04:05.000Z');
    expect(payload.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(payload.version).toMatch(/^\d+\.\d+\.\d+/);
  });
});

describe('checkReadiness', () => {
  it('fica pronto quando todas as dependências respondem', async () => {
    const report = await checkReadiness([
      { name: 'postgres', run: async () => true },
      { name: 'redis', run: async () => true },
    ]);

    expect(report.ok).toBe(true);
    expect(report.checks).toEqual({ postgres: 'ok', redis: 'ok' });
  });

  it('marca skip sem derrubar a prontidão', async () => {
    const report = await checkReadiness([
      { name: 'postgres', run: async () => true },
      { name: 'storage', run: async () => 'skip' },
    ]);

    expect(report.ok).toBe(true);
    expect(report.checks.storage).toBe('skip');
  });

  it('falha quando uma dependência lança erro', async () => {
    const report = await checkReadiness([
      { name: 'postgres', run: async () => true },
      {
        name: 'redis',
        run: async () => {
          throw new Error('fora do ar');
        },
      },
    ]);

    expect(report.ok).toBe(false);
    expect(report.checks.redis).toBe('fail');
  });

  it('aplica timeout duro e não pendura a resposta', async () => {
    vi.useFakeTimers();
    const pending = checkReadiness(
      [
        {
          name: 'lento',
          run: () => new Promise<boolean>(() => undefined),
        },
      ],
      { timeoutMs: 100 },
    );

    await vi.advanceTimersByTimeAsync(150);
    const report = await pending;
    vi.useRealTimers();

    expect(report.ok).toBe(false);
    expect(report.checks.lento).toBe('fail');
  });
});
