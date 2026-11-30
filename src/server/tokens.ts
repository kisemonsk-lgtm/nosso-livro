import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { hash, verify, type Algorithm } from '@node-rs/argon2';

export type TokenKind = 'edit' | 'public';

const PREFIX: Record<TokenKind, string> = {
  edit: 'edt_',
  public: 'pub_',
};

/**
 * 32 bytes de entropia, base64url. O prefixo é só para diagnóstico humano;
 * nunca é usado como prova de validade.
 */
export function generateToken(kind: TokenKind): string {
  return PREFIX[kind] + randomBytes(32).toString('base64url');
}

/** Token de rascunho: não é credencial de álbum, só chave de cookie. */
export function generateCookieToken(): string {
  return 'drf_' + randomBytes(32).toString('base64url');
}

/**
 * Hash rápido e determinístico para busca indexada. O segredo impede que um
 * vazamento do banco permita testar tokens offline sem APP_SECRET.
 */
export function lookupHash(token: string, secret: string): string {
  return createHmac('sha256', secret).update(token).digest('base64url');
}

const ARGON_OPTIONS =
  process.env.NODE_ENV === 'test'
    ? { algorithm: 2 as Algorithm, memoryCost: 1024, timeCost: 1, parallelism: 1 }
    : { algorithm: 2 as Algorithm, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export function hashToken(token: string): Promise<string> {
  return hash(token, ARGON_OPTIONS);
}

export async function verifyTokenHash(tokenHash: string, token: string): Promise<boolean> {
  try {
    return await verify(tokenHash, token);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | null = null;

/**
 * Verificação descartável para igualar o custo entre "álbum não existe" e
 * "token errado". Sem isso, o tempo de resposta vira oráculo.
 */
export async function dummyVerify(token: string): Promise<void> {
  dummyHash ??= hashToken('dummy-token-for-timing-only');
  await verifyTokenHash(await dummyHash, token);
}

export function constantTimeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
