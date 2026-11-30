import { getMusicService } from '@/server/context';
import { albumTrackAddSchema } from '@/server/schemas';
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

export async function GET(request: Request, context: Context) {
  return api(async () => {
    const { id } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'music-read',
      LIMITS.read.limit,
      LIMITS.read.windowMs,
    );

    const tracks = await getMusicService().list(id, editToken(request));
    return jsonResponse({ tracks });
  });
}

export async function POST(request: Request, context: Context) {
  return api(async () => {
    const { id } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'music-write',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    const input = await readValidated(request, albumTrackAddSchema);
    const track = await getMusicService().add(id, editToken(request), input);

    return jsonResponse({ track }, { status: 201 });
  });
}
