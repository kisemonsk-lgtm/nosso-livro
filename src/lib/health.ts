export type CheckStatus = 'ok' | 'fail' | 'skip';

export type ReadinessReport = {
  ok: boolean;
  checks: Record<string, CheckStatus>;
  version: string;
  uptimeSeconds: number;
  timestamp: string;
};

export type DependencyCheck = {
  name: string;
  run: () => Promise<boolean | 'skip'>;
};

const VERSION = process.env.npm_package_version ?? '0.1.0';

export function livenessPayload(now = new Date()): {
  ok: true;
  version: string;
  uptimeSeconds: number;
  timestamp: string;
} {
  return {
    ok: true,
    version: VERSION,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: now.toISOString(),
  };
}

export async function checkReadiness(
  dependencies: DependencyCheck[],
  options: { timeoutMs?: number; now?: Date } = {},
): Promise<ReadinessReport> {
  const timeoutMs = options.timeoutMs ?? 2_500;
  const now = options.now ?? new Date();

  const results = await Promise.all(
    dependencies.map(async (dependency): Promise<[string, CheckStatus]> => {
      try {
        const result = await Promise.race([
          dependency.run(),
          new Promise<false>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
        ]);
        if (result === 'skip') return [dependency.name, 'skip'];
        return [dependency.name, result ? 'ok' : 'fail'];
      } catch {
        return [dependency.name, 'fail'];
      }
    }),
  );

  const checks = Object.fromEntries(results) as Record<string, CheckStatus>;

  return {
    ok: Object.values(checks).every((status) => status !== 'fail'),
    checks,
    version: VERSION,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: now.toISOString(),
  };
}
