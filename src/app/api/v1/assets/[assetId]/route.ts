import { getMediaService } from '@/server/context';
import {
  api,
  editToken,
  enforceRateLimit,
  getServices,
  jsonResponse,
  LIMITS,
} from '@/server/route-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ assetId: string }> };

export async function GET(request: Request, context: Context) {
  return api(async () => {
    const { assetId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'asset-read',
      LIMITS.read.limit,
      LIMITS.read.windowMs,
    );

    const media = getMediaService();
    const asset = await media.get(assetId, editToken(request));
    return jsonResponse({ asset });
  });
}
