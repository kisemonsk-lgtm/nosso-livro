import { afterEach, describe, expect, it } from 'vitest';
import { getServerEnv, resetServerEnvCache } from '@/lib/env';

const validEnv = {
  NODE_ENV: 'test',
  APP_SECRET: 'a'.repeat(32),
  DATABASE_URL: 'postgresql://livro:livro@localhost:5432/livro',
  REDIS_URL: 'redis://localhost:6379',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_BUCKET: 'livro',
  S3_ACCESS_KEY: 'livro',
  S3_SECRET_KEY: 'livro-secret',
} satisfies NodeJS.ProcessEnv;

afterEach(() => {
  resetServerEnvCache();
});

describe('getServerEnv', () => {
  it('aplica defaults seguros', () => {
    const env = getServerEnv(validEnv);

    expect(env.PORT).toBe(3000);
    expect(env.PUBLIC_URL).toBe('http://localhost:3000');
    expect(env.S3_FORCE_PATH_STYLE).toBe(true);
    expect(env.DRAFT_COOKIE_NAME).toBe('livro_draft');
    expect(env.LLM_PROVIDER).toBe('mock');
  });

  it('rejeita APP_SECRET curto com mensagem clara', () => {
    expect(() => getServerEnv({ ...validEnv, APP_SECRET: 'curto' })).toThrowError(/APP_SECRET/);
  });

  it('rejeita URL de banco ausente', () => {
    const { DATABASE_URL: _ignored, ...withoutDb } = validEnv;
    expect(() => getServerEnv(withoutDb)).toThrowError(/DATABASE_URL/);
  });

  it('converte strings numéricas', () => {
    const env = getServerEnv({ ...validEnv, PORT: '4321', DRAFT_TOKEN_TTL_DAYS: '7' });

    expect(env.PORT).toBe(4321);
    expect(env.DRAFT_TOKEN_TTL_DAYS).toBe(7);
  });
});
