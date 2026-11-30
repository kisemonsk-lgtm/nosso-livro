import { getReportService } from '@/server/context';
import {
  api,
  enforceRateLimit,
  getServices,
  jsonResponse,
  LIMITS,
  readValidated,
} from '@/server/route-helpers';
import { reportCreateSchema } from '@/server/schemas';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ token: string }> };

export async function POST(request: Request, context: Context) {
  return api(async () => {
    const { token } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'public-report',
      LIMITS.report.limit,
      LIMITS.report.windowMs,
    );

    const input = await readValidated(request, reportCreateSchema);
    const report = await getReportService().submit(token, input);

    return jsonResponse({ report }, { status: 201 });
  });
}
