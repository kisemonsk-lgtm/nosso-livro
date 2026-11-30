export interface SecurityHeaderOptions {
  production: boolean;
  s3Origin?: string | null;
  publicOrigin?: string | null;
}

export interface SecurityHeader {
  key: string;
  value: string;
}

/**
 * Normaliza uma URL para origem (esquema + host + porta). Valores inválidos
 * são ignorados para não quebrar o build por causa de uma env incompleta.
 */
export function normalizeOrigin(value?: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

/**
 * CSP compatível com o App Router sem nonce: o bootstrap do Next injeta
 * scripts inline, então `unsafe-inline` é necessário nesta fase. A política
 * ainda bloqueia objetos, frames de terceiros e formulários externos, e libera
 * mídia apenas do próprio site e do endpoint S3 configurado.
 */
export function buildContentSecurityPolicy(options: SecurityHeaderOptions): string {
  const { production } = options;
  const s3 = normalizeOrigin(options.s3Origin);
  const publicOrigin = normalizeOrigin(options.publicOrigin);

  const scripts = ["'self'", "'unsafe-inline'", ...(production ? [] : ["'unsafe-eval'"])];
  const styles = ["'self'", "'unsafe-inline'"];
  const images = unique([
    "'self'",
    'data:',
    'blob:',
    'https:',
    // S3/MinIO auto-hospedado pode servir mídia assinada por HTTP. O browser
    // bloqueia mixed content em páginas HTTPS; permitir aqui não enfraquece
    // scripts nem conexões da API.
    'http:',
    ...(s3 ? [s3] : []),
  ]);
  const media = unique(["'self'", 'blob:', 'https:', 'http:', ...(s3 ? [s3] : [])]);
  const connects = unique([
    "'self'",
    'https:',
    'wss:',
    ...(production ? [] : ['http:', 'ws:']),
    ...(publicOrigin ? [publicOrigin] : []),
    ...(s3 ? [s3] : []),
  ]);

  return [
    "default-src 'self'",
    `script-src ${scripts.join(' ')}`,
    `style-src ${styles.join(' ')}`,
    `img-src ${images.join(' ')}`,
    `media-src ${media.join(' ')}`,
    "font-src 'self' data:",
    `connect-src ${connects.join(' ')}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function buildSecurityHeaders(options: SecurityHeaderOptions): SecurityHeader[] {
  const headers: SecurityHeader[] = [
    { key: 'Content-Security-Policy', value: buildContentSecurityPolicy(options) },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'DENY' },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
    { key: 'X-DNS-Prefetch-Control', value: 'off' },
    { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
  ];

  if (options.production) {
    headers.push({
      key: 'Strict-Transport-Security',
      value: 'max-age=31536000; includeSubDomains',
    });
  }

  return headers;
}
