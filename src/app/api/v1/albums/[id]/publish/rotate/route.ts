import {
  albumView,
  api,
  editToken,
  enforceRateLimit,
  getServices,
  jsonResponse,
  LIMITS,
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
      'album-publish',
      LIMITS.publish.limit,
      LIMITS.publish.windowMs,
    );

    const result = await services.albums.publish(id, editToken(request), { rotate: true });

    return jsonResponse({
      album: albumView(result.album),
      publicToken: result.publicToken,
      publicUrl: result.publicUrl,
      alreadyPublished: result.alreadyPublished,
      rotated: result.rotated,
    });
  });
}
