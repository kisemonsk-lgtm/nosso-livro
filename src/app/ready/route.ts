import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkReadiness, type DependencyCheck } from '@/lib/health';
import { pingRedis } from '@/lib/redis';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function storageEndpoint(): string | null {
  const raw = process.env.S3_ENDPOINT;
  if (!raw) return null;

  try {
    const url = new URL(raw);
    const isLocal = ['localhost', '127.0.0.1', 'minio'].includes(url.hostname);
    return isLocal ? raw.replace(/\/+$/, '') : null;
  } catch {
    return null;
  }
}

function dependencies(): DependencyCheck[] {
  const checks: DependencyCheck[] = [
    {
      name: 'postgres',
      run: async () => {
        await prisma.$queryRaw`SELECT 1`;
        return true;
      },
    },
    {
      name: 'redis',
      run: () => pingRedis(),
    },
  ];

  const endpoint = storageEndpoint();
  checks.push({
    name: 'storage',
    run: async () => {
      if (!endpoint) return 'skip';
      const response = await fetch(`${endpoint}/minio/health/live`, {
        signal: AbortSignal.timeout(2_000),
        cache: 'no-store',
      });
      return response.ok;
    },
  });

  return checks;
}

export async function GET() {
  const report = await checkReadiness(dependencies());
  return NextResponse.json(report, {
    status: report.ok ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
