import { getMusicService } from '@/server/context';
import { albumTrackUpdateSchema } from '@/server/schemas';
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

type Context = { params: Promise<{ id: string; albumTrackId: string }> };

export async function PATCH(request: Request, context: Context) {
  return api(async () => {
    const { id, albumTrackId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'music-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    const input = await readValidated(request, albumTrackUpdateSchema);
    const track = await getMusicService().update(id, albumTrackId, editToken(request), input);

    return jsonResponse({ track });
  });
}

export async function DELETE(request: Request, context: Context) {
  return api(async () => {
    const { id, albumTrackId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'music-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    await getMusicService().remove(id, albumTrackId, editToken(request));
    return jsonResponse({ removed: true });
  });
}
