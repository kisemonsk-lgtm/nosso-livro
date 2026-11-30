import { getServerEnv } from '@/lib/env';
import { buildOpenApiDocument } from '@/server/openapi';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function GET() {
  const env = getServerEnv();
  return new Response(JSON.stringify(buildOpenApiDocument(env.PUBLIC_URL), null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
