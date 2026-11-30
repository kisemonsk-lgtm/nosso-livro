import { getRetentionService } from '@/server/context';
import {
  api,
  enforceRateLimit,
  getServices,
  jsonResponse,
  LIMITS,
  readValidated,
  requireMaintenanceAccess,
} from '@/server/route-helpers';
import { retentionRunSchema } from '@/server/schemas';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function gate(request: Request) {
  const services = getServices();
  requireMaintenanceAccess(request, services.env);

  await enforceRateLimit(
    services.limiter,
    request,
    services.env.APP_SECRET,
    'maintenance-retention',
    LIMITS.maintenance.limit,
    LIMITS.maintenance.windowMs,
  );

  return services;
}

export async function GET(request: Request) {
  return api(async () => {
    await gate(request);
    const plan = await getRetentionService().plan();
    return jsonResponse({ plan });
  });
}

export async function POST(request: Request) {
  return api(async () => {
    await gate(request);
    const input = await readValidated(request, retentionRunSchema);
    const report = await getRetentionService().run(input);
    return jsonResponse({ report });
  });
}
