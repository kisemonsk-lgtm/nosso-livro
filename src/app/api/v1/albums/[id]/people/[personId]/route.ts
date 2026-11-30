import { personUpdateSchema } from '@/server/schemas';
import { personView } from '@/server/context';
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

type Context = { params: Promise<{ id: string; personId: string }> };

export async function PATCH(request: Request, context: Context) {
  return api(async () => {
    const { id, personId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'album-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    const patch = await readValidated(request, personUpdateSchema);
    const person = await services.content.updatePerson(id, personId, editToken(request), patch);

    return jsonResponse({ person: personView(person) });
  });
}

export async function DELETE(request: Request, context: Context) {
  return api(async () => {
    const { id, personId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'album-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    await services.content.removePerson(id, personId, editToken(request));
    return new Response(null, { status: 204 });
  });
}
