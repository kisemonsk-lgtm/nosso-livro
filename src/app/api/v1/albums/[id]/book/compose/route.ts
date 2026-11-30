import { getBookService } from '@/server/context';
import { bookComposeSchema } from '@/server/schemas';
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

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  return api(async () => {
    const { id } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'book-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    const input = await readValidated(request, bookComposeSchema);
    const result = await getBookService().apply(id, editToken(request), input);

    return jsonResponse(result);
  });
}
