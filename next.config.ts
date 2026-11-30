import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';
import { buildSecurityHeaders } from './src/lib/security';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const production = process.env.NODE_ENV === 'production';
const securityHeaders = buildSecurityHeaders({
  production,
  s3Origin: process.env.S3_ENDPOINT,
  publicOrigin: process.env.PUBLIC_URL,
});

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: projectRoot,
  serverExternalPackages: ['ffmpeg-static', 'ffprobe-static'],
  // Os binários do ffmpeg/ffprobe são resolvidos em runtime por caminho, fora
  // do grafo de imports. Sem isso o standalone não os copia para o runner.
  outputFileTracingIncludes: {
    '/api/v1/assets/**/*': ['./node_modules/ffmpeg-static/**', './node_modules/ffprobe-static/**'],
  },
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      {
        // O token está na URL: não vaza por Referer e nunca entra em cache
        // compartilhado ou índice de busca.
        source: '/a/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        ],
      },
      {
        source: '/api/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ];
  },
};

export default nextConfig;
