import { getBookService } from '@/server/context';
import {
  api,
  editToken,
  enforceRateLimit,
  getServices,
  jsonResponse,
  LIMITS,
} from '@/server/route-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return api(async () => {
    const { id } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'book-read',
      LIMITS.read.limit,
      LIMITS.read.windowMs,
    );

    const params = new URL(request.url).searchParams;
    const seed = params.get('seed')?.trim();
    const retrospective = ['1', 'true', 'yes'].includes(
      (params.get('retrospective') ?? '').toLowerCase(),
    );
    const book = await getBookService().preview(id, editToken(request), {
      ...(seed ? { seed: seed.slice(0, 64) } : {}),
      retrospective,
    });

    return jsonResponse({ book });
  });
}
