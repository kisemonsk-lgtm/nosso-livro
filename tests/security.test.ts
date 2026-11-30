import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy, buildSecurityHeaders, normalizeOrigin } from '@/lib/security';

describe('security headers', () => {
  it('monta uma CSP restritiva com origens de mídia e bloqueio de frames', () => {
    const csp = buildContentSecurityPolicy({
      production: true,
      s3Origin: 'https://media.livro.test',
      publicOrigin: 'https://livro.test',
    });

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain('https://media.livro.test');
    expect(csp).toContain('https://livro.test');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("base-uri 'self'");
  });

  it('inclui eval e websocket apenas fora de produção', () => {
    const development = buildContentSecurityPolicy({ production: false });
    expect(development).toContain("'unsafe-eval'");
    expect(development).toContain('ws:');

    const production = buildContentSecurityPolicy({ production: true });
    expect(production).not.toContain("'unsafe-eval'");
    expect(production).not.toContain('ws:');
  });

  it('adiciona HSTS só em produção e mantém cabeçalhos básicos', () => {
    const headers = buildSecurityHeaders({ production: true });
    const map = new Map(headers.map((header) => [header.key, header.value]));

    expect(map.get('Strict-Transport-Security')).toContain('max-age=31536000');
    expect(map.get('X-Content-Type-Options')).toBe('nosniff');
    expect(map.get('X-Frame-Options')).toBe('DENY');
    expect(map.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(map.get('Permissions-Policy')).toContain('camera=()');
    expect(map.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(map.get('X-Permitted-Cross-Domain-Policies')).toBe('none');

    const dev = new Map(
      buildSecurityHeaders({ production: false }).map((header) => [header.key, header.value]),
    );
    expect(dev.has('Strict-Transport-Security')).toBe(false);
  });

  it('ignora origens inválidas sem derrubar a política', () => {
    expect(normalizeOrigin('não é uma url')).toBeNull();
    expect(normalizeOrigin('https://exemplo.test/a?b=1')).toBe('https://exemplo.test');
    expect(normalizeOrigin(null)).toBeNull();

    const csp = buildContentSecurityPolicy({
      production: true,
      s3Origin: '???',
      publicOrigin: undefined,
    });
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain('???');
  });
});
