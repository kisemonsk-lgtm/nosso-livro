import { z } from 'zod';

/**
 * Env é validado no primeiro uso, nunca no import, para que `next build`
 * rode sem segredos de runtime. Rotas que dependem de banco/redis chamam
 * `getServerEnv()` e falham de forma explícita.
 */
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  PUBLIC_URL: z.string().url().default('http://localhost:3000'),
  APP_SECRET: z.string().min(32, 'APP_SECRET precisa de pelo menos 32 caracteres.'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: z
    .string()
    .default('true')
    .transform((value) => value === 'true'),
  S3_PRESIGN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  MEDIA_CONCURRENCY: z.coerce.number().int().positive().max(8).default(2),
  DRAFT_COOKIE_NAME: z.string().default('livro_draft'),
  PUBLIC_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(365),
  DRAFT_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  LLM_PROVIDER: z.enum(['openai', 'anthropic', 'ollama', 'mock']).default('mock'),
  LLM_MODEL: z.string().optional(),
  LLM_BASE_URL: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().url().optional(),
  ),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().max(120_000).default(20_000),
  LLM_DAILY_LIMIT: z.coerce.number().int().positive().max(1000).default(20),
  LLM_INPUT_COST_MICROS_PER_MILLION: z.coerce.number().int().min(0).default(0),
  LLM_OUTPUT_COST_MICROS_PER_MILLION: z.coerce.number().int().min(0).default(0),
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  OLLAMA_URL: z.string().url().default('http://localhost:11434'),
  SENTRY_DSN: z.string().optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  MAINTENANCE_SECRET: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().min(32, 'MAINTENANCE_SECRET precisa de pelo menos 32 caracteres.').optional(),
  ),
  RETENTION_ALBUM_DAYS: z.coerce.number().int().positive().max(3650).default(30),
  RETENTION_ASSET_HOURS: z.coerce.number().int().positive().max(8760).default(24),
  RETENTION_DRAFT_DAYS: z.coerce.number().int().positive().max(3650).default(30),
  RETENTION_REPORT_DAYS: z.coerce.number().int().positive().max(3650).default(180),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;

export function getServerEnv(source: NodeJS.ProcessEnv = process.env): ServerEnv {
  if (cached) return cached;

  const parsed = serverEnvSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configuração de ambiente inválida — ${details}`);
  }

  cached = parsed.data;
  return cached;
}

/** Só para testes: limpa o cache entre casos. */
export function resetServerEnvCache(): void {
  cached = null;
}
