import { assetPresignSchema } from '@/server/schemas';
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

export async function POST(request: Request) {
  return api(async () => {
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'asset-presign',
      LIMITS.media.limit,
      LIMITS.media.windowMs,
    );

    const input = await readValidated(request, assetPresignSchema);
    const media = getMediaService();
    const result = await media.presign(input.albumId, editToken(request), input);

    return jsonResponse(
      {
        asset: {
          id: result.asset.id,
          kind: result.asset.kind,
          status: result.asset.status,
          mime: result.asset.mime,
          bytes: result.asset.bytes,
        },
        upload: result.upload,
        expiresAt: result.expiresAt,
      },
      { status: 201 },
    );
  });
}
