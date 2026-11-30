import { getMusicService } from '@/server/context';
import { api, enforceRateLimit, getServices, jsonResponse, LIMITS } from '@/server/route-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  return api(async () => {
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'music-read',
      LIMITS.read.limit,
      LIMITS.read.windowMs,
    );

    const tracks = await getMusicService().catalog();
    return jsonResponse({ tracks });
  });
}
