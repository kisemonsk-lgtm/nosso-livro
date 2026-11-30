import { getObservabilityService } from '@/server/context';
import {
  api,
  enforceRateLimit,
  getServices,
  jsonResponse,
  LIMITS,
  requireMaintenanceAccess,
} from '@/server/route-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  return api(async () => {
    const services = getServices();
    requireMaintenanceAccess(request, services.env);

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'maintenance-observability',
      LIMITS.maintenance.limit,
      LIMITS.maintenance.windowMs,
    );

    const overview = await getObservabilityService().overview(20);
    return jsonResponse(overview);
  });
}
