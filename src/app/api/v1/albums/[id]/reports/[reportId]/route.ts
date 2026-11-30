import { getReportService } from '@/server/context';
import { ValidationError } from '@/server/errors';
import {
  api,
  editToken,
  enforceRateLimit,
  getServices,
  jsonResponse,
  LIMITS,
  readValidated,
} from '@/server/route-helpers';
import { reportUpdateSchema } from '@/server/schemas';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string; reportId: string }> };

export async function PATCH(request: Request, context: Context) {
  return api(async () => {
    const { id, reportId } = await context.params;
    const services = getServices();

    await enforceRateLimit(
      services.limiter,
      request,
      services.env.APP_SECRET,
      'album-report-update',
      LIMITS.write.limit,
      LIMITS.write.windowMs,
    );

    const input = await readValidated(request, reportUpdateSchema);
    if (input.unpublish && input.status !== 'ACTIONED') {
      throw new ValidationError({
        unpublish: 'Despublicar só é possível ao marcar a denúncia como resolvida.',
      });
    }

    const report = await getReportService().resolve(id, editToken(request), reportId, input);

    // A denúncia é resolvida antes da despublicação para não tirar o livro do
    // ar se a transição for inválida. Se a despublicação falhar, a denúncia
    // continua registrada e o criador pode repetir a ação.
    if (input.unpublish) {
      await services.albums.unpublish(id, editToken(request));
    }

    return jsonResponse({ report, unpublished: input.unpublish });
  });
}
