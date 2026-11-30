import { assetCommitSchema } from '@/server/schemas';
import { getMediaService } from '@/server/context';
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

type Context = { params: Promise<{ assetId: string }> };

export async function POST(request: Request, context: Context) {
  return api(async () => {
    const { assetId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'asset-commit',
      LIMITS.media.limit,
      LIMITS.media.windowMs,
    );

    const input = await readValidated(request, assetCommitSchema);
    const media = getMediaService();
    const asset = await media.commit(assetId, editToken(request), input.checksum);

    return jsonResponse({
      asset: {
        id: asset.id,
        kind: asset.kind,
        status: asset.status,
        mime: asset.mime,
        bytes: asset.bytes,
      },
    });
  });
}
