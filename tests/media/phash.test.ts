import { describe, expect, it } from 'vitest';
import { phashFromGray } from '@/server/media/phash';

function gradient(): Uint8Array {
  const pixels = new Uint8Array(32 * 32);
  for (let y = 0; y < 32; y += 1) {
    for (let x = 0; x < 32; x += 1) {
      pixels[y * 32 + x] = (x * 8 + y * 2) % 256;
    }
  }
  return pixels;
}

describe('pHash', () => {
  it('é determinístico para a mesma imagem', () => {
    expect(phashFromGray(gradient())).toBe(phashFromGray(gradient()));
  });

  it('distingue imagens diferentes', () => {
    const solid = new Uint8Array(32 * 32).fill(128);
    const hashA = phashFromGray(solid);
    const hashB = phashFromGray(gradient());

    expect(hashA).not.toBe(hashB);
  });

  it('devolve 16 caracteres hexadecimais', () => {
    expect(phashFromGray(gradient())).toMatch(/^[a-f0-9]{16}$/);
  });

  it('rejeita tamanho errado', () => {
    expect(() => phashFromGray(new Uint8Array(10))).toThrow(/1024/);
  });
});
