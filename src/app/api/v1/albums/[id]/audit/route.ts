import { getObservabilityService } from '@/server/context';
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
      'album-audit',
      LIMITS.read.limit,
      LIMITS.read.windowMs,
    );

    const audit = await getObservabilityService().albumAudit(id, editToken(request), 50);
    return jsonResponse({ audit });
  });
}
