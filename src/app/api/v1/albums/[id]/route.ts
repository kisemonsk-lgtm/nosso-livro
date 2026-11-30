import { albumUpdateSchema } from '@/server/schemas';
import {
  albumView,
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

export async function GET(request: Request, context: Context) {
  return api(async () => {
    const { id } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'album-read',
      LIMITS.read.limit,
      LIMITS.read.windowMs,
    );

    const album = await services.albums.getForEdit(id, editToken(request));
    return jsonResponse({ album: albumView(album) });
  });
}

export async function PATCH(request: Request, context: Context) {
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

    const patch = await readValidated(request, albumUpdateSchema);
    const album = await services.albums.update(id, editToken(request), patch);
    return jsonResponse({ album: albumView(album) });
  });
}

export async function DELETE(request: Request, context: Context) {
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

    await services.albums.remove(id, editToken(request));
    return new Response(null, { status: 204 });
  });
}
