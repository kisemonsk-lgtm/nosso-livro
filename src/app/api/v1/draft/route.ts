import { draftPutSchema } from '@/server/schemas';
import { draftView } from '@/server/context';
import {
  api,
  attachDraftCookie,
  draftCookie,
  enforceRateLimit,
  getServices,
  jsonResponse,
  LIMITS,
  readValidated,
} from '@/server/route-helpers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  return api(async () => {
    const services = getServices();
    const { env } = services;

    await enforceRateLimit(
      services.limiter,
      request,
      env.APP_SECRET,
      'draft',
      LIMITS.draft.limit,
      LIMITS.draft.windowMs,
    );

    const view = await services.drafts.get(draftCookie(request, env));
    const response = jsonResponse({
      draft: draftView(view.draft),
      isNew: view.isNew,
    });

    return view.isNew ? attachDraftCookie(response, env, view.cookieToken) : response;
  });
}

export async function PUT(request: Request) {
  return api(async () => {
    const services = getServices();
    const { env } = services;

    await enforceRateLimit(
      services.limiter,
      request,
      env.APP_SECRET,
      'draft',
      LIMITS.draft.limit,
      LIMITS.draft.windowMs,
    );

    const input = await readValidated(request, draftPutSchema);
    const cookie = draftCookie(request, env);
    const draft = await services.drafts.put(cookie, input);

    const response = jsonResponse({ draft: draftView(draft) });
    return cookie ? attachDraftCookie(response, env, cookie) : response;
  });
}
