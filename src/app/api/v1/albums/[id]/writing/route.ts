import { getWritingService } from '@/server/context';
import { writingRequestSchema } from '@/server/schemas';
import {
  api,
  editToken,
  enforceRateLimit,
  getServices,
  jsonResponse,
  LIMITS,
  readValidated,
} from '@/server/route-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  return api(async () => {
    const { id } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'writing',
      LIMITS.writing.limit,
      LIMITS.writing.windowMs,
    );

    const input = await readValidated(request, writingRequestSchema);
    const result = await getWritingService().generate(id, editToken(request), input);

    return jsonResponse(result);
  });
}
