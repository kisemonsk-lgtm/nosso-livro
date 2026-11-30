import { getExportService } from '@/server/context';
import { api, editToken, enforceRateLimit, getServices, LIMITS } from '@/server/route-helpers';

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
      'album-export-archive',
      LIMITS.export.limit,
      LIMITS.export.windowMs,
    );

    const { filename, data } = await getExportService().archive(id, editToken(request));

    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(data.length),
        'Cache-Control': 'no-store',
      },
    });
  });
}
