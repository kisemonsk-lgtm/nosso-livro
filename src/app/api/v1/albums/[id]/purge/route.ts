import { getRetentionService } from '@/server/context';
import {
  api,
  editToken,
  enforceRateLimit,
  getServices,
  jsonResponse,
  LIMITS,
  readValidated,
} from '@/server/route-helpers';
import { purgeAlbumSchema } from '@/server/schemas';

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
      'album-purge',
      LIMITS.publish.limit,
      LIMITS.publish.windowMs,
    );

    const input = await readValidated(request, purgeAlbumSchema);
    const purge = await getRetentionService().purgeNow(id, editToken(request), input.confirmSlug);

    return jsonResponse({ purge });
  });
}
