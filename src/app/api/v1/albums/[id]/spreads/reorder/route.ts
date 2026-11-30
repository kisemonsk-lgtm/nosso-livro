import { reorderSchema } from '@/server/schemas';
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
      'album-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    const { ids } = await readValidated(request, reorderSchema);
    await services.content.reorderSpreads(id, editToken(request), ids);

    return jsonResponse({ ok: true, count: ids.length });
  });
}
