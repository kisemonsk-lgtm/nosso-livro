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

export async function POST(request: Request, context: Context) {
  return api(async () => {
    const { assetId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'asset-retry',
      LIMITS.media.limit,
      LIMITS.media.windowMs,
    );

    const media = getMediaService();
    const asset = await media.retry(assetId, editToken(request));

    return jsonResponse({
      asset: {
        id: asset.id,
        kind: asset.kind,
        status: asset.status,
        attempts: asset.attempts,
        error: asset.error,
      },
    });
  });
}
