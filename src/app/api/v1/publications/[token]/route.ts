import { getPublicationService } from '@/server/context';
import { api, enforceRateLimit, getServices, jsonResponse, LIMITS } from '@/server/route-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ token: string }> };

export async function GET(request: Request, context: Context) {
  return api(async () => {
    const { token } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'public-read',
      LIMITS.read.limit,
      LIMITS.read.windowMs,
    );

    const publication = await getPublicationService().getByToken(token);
    return jsonResponse({ publication });
  });
}
