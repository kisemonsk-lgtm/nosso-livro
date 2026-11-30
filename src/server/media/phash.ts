const SIZE = 32;
const LOW = 8;

const COS: number[][] = Array.from({ length: SIZE }, (_, u) =>
  Array.from({ length: SIZE }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / (2 * SIZE))),
);

/**
 * DCT 2D separável. Para 32x32 isso é barato e evita dependência nativa.
 */
function dct2d(gray: Uint8Array): Float64Array {
  const temp = new Float64Array(SIZE * SIZE);
  const out = new Float64Array(SIZE * SIZE);

  for (let y = 0; y < SIZE; y += 1) {
    for (let u = 0; u < SIZE; u += 1) {
      let sum = 0;
      for (let x = 0; x < SIZE; x += 1) {
        sum += (gray[y * SIZE + x] ?? 0) * (COS[u]?.[x] ?? 0);
      }
      temp[y * SIZE + u] = sum;
    }
  }

  for (let x = 0; x < SIZE; x += 1) {
    for (let v = 0; v < SIZE; v += 1) {
      let sum = 0;
      for (let y = 0; y < SIZE; y += 1) {
        sum += (temp[y * SIZE + x] ?? 0) * (COS[v]?.[y] ?? 0);
      }
      out[v * SIZE + x] = sum;
    }
  }

  return out;
}

/**
 * pHash perceptual: DCT 32x32, 8x8 de baixa frequência, mediana sem o DC.
 * 64 bits em hexadecimal. Robusto a resize e compressão leve.
 */
export function phashFromGray(gray: Uint8Array): string {
  if (gray.length !== SIZE * SIZE) {
    throw new Error(`pHash espera ${SIZE * SIZE} pixels em escala de cinza.`);
  }

  const coefficients = dct2d(gray);
  const values: number[] = [];

  for (let v = 0; v < LOW; v += 1) {
    for (let u = 0; u < LOW; u += 1) {
      if (v === 0 && u === 0) continue;
      values.push(coefficients[v * SIZE + u] ?? 0);
    }
  }

  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;

  let bits = '0';
  for (const value of values) bits += value > median ? '1' : '0';

  return BigInt('0b' + bits)
    .toString(16)
    .padStart(16, '0');
}
