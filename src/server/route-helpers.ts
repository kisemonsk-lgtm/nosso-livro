import type { ServerEnv } from '@/lib/env';
import {
  bearerToken,
  clientKey,
  errorResponse,
  jsonResponse,
  readCookie,
  readValidated,
  serializeCookie,
} from './http';
import { albumView, getServices } from './context';
import { AppError, NotFoundError } from './errors';
import { enforceRateLimit } from './rate-limit';
import { withIdempotency } from './idempotency';
import { constantTimeEqual, lookupHash } from './tokens';

export { albumView, getServices, enforceRateLimit, withIdempotency, jsonResponse, readValidated };

/** Envolve um handler e traduz qualquer erro conhecido em resposta JSON. */
export async function api(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    return errorResponse(error);
  }
}

export function editToken(request: Request): string | null {
  return bearerToken(request);
}

export function draftCookie(request: Request, env: ServerEnv): string | null {
  return readCookie(request, env.DRAFT_COOKIE_NAME);
}

export function draftHash(request: Request, env: ServerEnv): string | null {
  const cookie = draftCookie(request, env);
  return cookie ? lookupHash(cookie, env.APP_SECRET) : null;
}

export function ipScope(request: Request, env: ServerEnv): string {
  return clientKey(request, env.APP_SECRET);
}

/**
 * Rotas de manutenção usam um segredo separado do APP_SECRET e do token de
 * edição. Sem MAINTENANCE_SECRET configurado, a rota inexiste (503 explícito).
 */
export function requireMaintenanceAccess(request: Request, env: ServerEnv): void {
  if (!env.MAINTENANCE_SECRET) {
    throw new AppError(
      503,
      'maintenance_disabled',
      'Manutenção desativada: configure MAINTENANCE_SECRET para habilitar.',
    );
  }

  const provided = request.headers.get('x-maintenance-key') ?? '';
  if (!constantTimeEqual(provided, env.MAINTENANCE_SECRET)) {
    throw new NotFoundError();
  }
}

export function attachDraftCookie(
  response: Response,
  env: ServerEnv,
  cookieToken: string,
): Response {
  response.headers.append(
    'Set-Cookie',
    serializeCookie({
      name: env.DRAFT_COOKIE_NAME,
      value: cookieToken,
      maxAgeSeconds: env.DRAFT_TOKEN_TTL_DAYS * 24 * 60 * 60,
      secure: env.NODE_ENV === 'production',
    }),
  );
  return response;
}

export const LIMITS = {
  create: { limit: 10, windowMs: 60_000 },
  write: { limit: 120, windowMs: 60_000 },
  publish: { limit: 5, windowMs: 60_000 },
  draft: { limit: 120, windowMs: 60_000 },
  read: { limit: 240, windowMs: 60_000 },
  media: { limit: 120, windowMs: 60_000 },
  writing: { limit: 10, windowMs: 60_000 },
  export: { limit: 6, windowMs: 60_000 },
  report: { limit: 5, windowMs: 60 * 60_000 },
  maintenance: { limit: 30, windowMs: 60_000 },
} as const;
