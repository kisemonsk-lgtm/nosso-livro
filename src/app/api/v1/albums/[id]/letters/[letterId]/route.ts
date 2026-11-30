import { letterUpdateSchema } from '@/server/schemas';
import { letterView } from '@/server/context';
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

type Context = { params: Promise<{ id: string; letterId: string }> };

export async function PATCH(request: Request, context: Context) {
  return api(async () => {
    const { id, letterId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'album-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    const patch = await readValidated(request, letterUpdateSchema);
    const letter = await services.content.updateLetter(id, letterId, editToken(request), patch);

    return jsonResponse({ letter: letterView(letter) });
  });
}

export async function DELETE(request: Request, context: Context) {
  return api(async () => {
    const { id, letterId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'album-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    await services.content.removeLetter(id, letterId, editToken(request));
    return new Response(null, { status: 204 });
  });
}
