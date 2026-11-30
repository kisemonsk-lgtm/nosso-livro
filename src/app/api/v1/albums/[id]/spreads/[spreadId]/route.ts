import { spreadUpdateSchema } from '@/server/schemas';
import { spreadView } from '@/server/context';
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

type Context = { params: Promise<{ id: string; spreadId: string }> };

export async function PATCH(request: Request, context: Context) {
  return api(async () => {
    const { id, spreadId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'album-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    const patch = await readValidated(request, spreadUpdateSchema);
    const spread = await services.content.updateSpread(id, spreadId, editToken(request), patch);

    return jsonResponse({ spread: spreadView(spread) });
  });
}

export async function DELETE(request: Request, context: Context) {
  return api(async () => {
    const { id, spreadId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'album-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    await services.content.removeSpread(id, spreadId, editToken(request));
    return new Response(null, { status: 204 });
  });
}
