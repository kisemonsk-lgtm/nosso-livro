import { albumCreateSchema } from '@/server/schemas';
import {
  albumView,
  api,
  attachDraftCookie,
  draftCookie,
  draftHash,
  enforceRateLimit,
  getServices,
  ipScope,
  jsonResponse,
  LIMITS,
  readValidated,
  withIdempotency,
} from '@/server/route-helpers';
import { idempotencyKey } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request) {
  return api(async () => {
    const services = getServices();
    const { env } = services;

    await enforceRateLimit(
      services.limiter,
      request,
      env.APP_SECRET,
      'album-create',
      LIMITS.create.limit,
      LIMITS.create.windowMs,
    );

    const input = await readValidated(request, albumCreateSchema);
    const cookie = draftCookie(request, env);
    const cookieHash = draftHash(request, env);
    const key = idempotencyKey(request);
    const scope = cookieHash ?? ipScope(request, env);

    const run = async () => {
      const result = await services.albums.create(input, { draftCookieHash: cookieHash });
      return {
        album: albumView(result.album),
        editToken: result.editToken,
      };
    };

    const result = key
      ? await withIdempotency(services.idempotency, `${scope}:${key}`, run)
      : { value: await run(), replayed: false };

    const response = jsonResponse(
      { ...result.value, replayed: result.replayed },
      {
        status: result.replayed ? 200 : 201,
        headers: { Location: `/api/v1/albums/${result.value.album.id}` },
      },
    );

    return result.replayed || !cookie ? response : attachDraftCookie(response, env, cookie);
  });
}
