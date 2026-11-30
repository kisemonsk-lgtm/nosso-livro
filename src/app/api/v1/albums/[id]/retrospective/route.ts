import { getRetrospectiveService } from '@/server/context';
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
      'retrospective-read',
      LIMITS.read.limit,
      LIMITS.read.windowMs,
    );

    const retrospective = await getRetrospectiveService().get(id, editToken(request));
    return jsonResponse({ retrospective });
  });
}
