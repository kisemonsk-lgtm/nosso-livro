import { describe, expect, it } from 'vitest';
import {
  constantTimeEqual,
  dummyVerify,
  generateCookieToken,
  generateToken,
  hashToken,
  lookupHash,
  verifyTokenHash,
} from '@/server/tokens';

const SECRET = 'test-secret-0000000000000000000000000000';

describe('tokens', () => {
  it('gera tokens com prefixo e entropia suficiente', () => {
    const edit = generateToken('edit');
    const pub = generateToken('public');

    expect(edit.startsWith('edt_')).toBe(true);
    expect(pub.startsWith('pub_')).toBe(true);
    expect(edit.length).toBeGreaterThan(40);
    expect(new Set(Array.from({ length: 50 }, () => generateToken('edit'))).size).toBe(50);
  });

  it('gera token de cookie com prefixo próprio', () => {
    expect(generateCookieToken().startsWith('drf_')).toBe(true);
  });

  it('lookup é determinístico e depende do segredo', () => {
    const token = generateToken('edit');
    const a = lookupHash(token, SECRET);
    const b = lookupHash(token, SECRET);
    const c = lookupHash(token, SECRET + 'x');

    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).not.toContain(token);
  });

  it('hash argon2 verifica o token certo e rejeita o errado', async () => {
    const token = generateToken('edit');
    const hash = await hashToken(token);

    expect(hash).not.toBe(token);
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(verifyTokenHash(hash, token)).resolves.toBe(true);
    await expect(verifyTokenHash(hash, token + 'x')).resolves.toBe(false);
  });

  it('verify devolve false para hash corrompido em vez de lançar', async () => {
    await expect(verifyTokenHash('não-é-um-hash', 'token')).resolves.toBe(false);
  });

  it('dummyVerify paga o custo sem revelar nada', async () => {
    await expect(dummyVerify('qualquer-coisa')).resolves.toBeUndefined();
  });

  it('comparação de tempo constante valida igualdade', () => {
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
    expect(constantTimeEqual('abc', 'abd')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });
});
