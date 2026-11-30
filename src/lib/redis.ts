import Redis from 'ioredis';

const globalForRedis = globalThis as unknown as { redis?: Redis };

function createClient(): Redis {
  const url = process.env.REDIS_URL ?? 'redis://localhost:6379';

  return new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    connectTimeout: 3_000,
  });
}

export const redis = globalForRedis.redis ?? createClient();

if (process.env.NODE_ENV !== 'production') {
  globalForRedis.redis = redis;
}

/** Ping com timeout duro — usado pelo /ready. */
export async function pingRedis(timeoutMs = 2_000): Promise<boolean> {
  const client = redis;
  if (client.status === 'end' || client.status === 'close') {
    await client.connect().catch(() => undefined);
  }

  try {
    const result = await Promise.race([
      client.ping(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('redis timeout')), timeoutMs),
      ),
    ]);
    return result === 'PONG';
  } catch {
    return false;
  }
}
