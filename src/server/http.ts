import { createHmac } from 'node:crypto';
import type { z } from 'zod';
import {
  AppError,
  NotFoundError,
  PayloadTooLargeError,
  TooManyRequestsError,
  ValidationError,
} from './errors';

const MAX_BODY_BYTES = 256 * 1024;

export function jsonResponse(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(init.headers ?? {}),
    },
  });
}

export function notFoundResponse(): Response {
  const error = new NotFoundError();
  return jsonResponse(
    { error: error.code, message: error.message },
    { status: error.status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export function errorResponse(error: unknown): Response {
  if (error instanceof TooManyRequestsError) {
    return jsonResponse(
      { error: error.code, message: error.message },
      {
        status: error.status,
        headers: {
          'Retry-After': String(error.retryAfterSeconds),
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  if (error instanceof AppError) {
    return jsonResponse(
      {
        error: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
      },
      { status: error.status },
    );
  }

  console.error('[api] erro inesperado', error);
  return jsonResponse(
    { error: 'internal_error', message: 'Erro interno. Tente de novo.' },
    { status: 500 },
  );
}

export async function readJson(request: Request): Promise<unknown> {
  const declared = request.headers.get('content-length');
  if (declared && Number(declared) > MAX_BODY_BYTES) {
    throw new PayloadTooLargeError();
  }

  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) {
    throw new PayloadTooLargeError();
  }

  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new ValidationError({ body: 'JSON inválido.' });
  }
}

export async function readValidated<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.infer<T>> {
  const body = await readJson(request);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  return parsed.data;
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const [scheme, value] = header.split(' ');
  if (!value || scheme?.toLowerCase() !== 'bearer') return null;
  return value.trim() || null;
}

export function clientKey(request: Request, secret: string): string {
  const forwarded = request.headers.get('x-forwarded-for');
  const ip = forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  return createHmac('sha256', secret).update(ip).digest('base64url').slice(0, 32);
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;

  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export function serializeCookie(options: {
  name: string;
  value: string;
  maxAgeSeconds: number;
  secure: boolean;
}): string {
  const parts = [
    `${options.name}=${encodeURIComponent(options.value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`,
  ];
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

export function idempotencyKey(request: Request): string | null {
  const key = request.headers.get('idempotency-key');
  if (!key) return null;
  if (key.length < 8 || key.length > 128) {
    throw new ValidationError({ 'Idempotency-Key': 'Use entre 8 e 128 caracteres.' });
  }
  return key;
}
