import type { AssetKind } from '../domain';

export interface SniffResult {
  mime: string;
  kind: AssetKind;
}

function startsWith(buffer: Buffer, bytes: number[]): boolean {
  if (buffer.length < bytes.length) return false;
  return bytes.every((byte, index) => buffer[index] === byte);
}

/**
 * Lê os primeiros bytes e decide o tipo real. O MIME declarado nunca é
 * confiável: o commit só aceita se o conteúdo bater com o que foi prometido.
 */
export function sniff(buffer: Buffer): SniffResult | null {
  if (!buffer || buffer.length < 12) return null;

  if (startsWith(buffer, [0xff, 0xd8, 0xff])) {
    return { mime: 'image/jpeg', kind: 'IMAGE' };
  }

  if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mime: 'image/png', kind: 'IMAGE' };
  }

  const ascii = buffer.toString('ascii', 0, 12);

  if (ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a')) {
    return { mime: 'image/gif', kind: 'IMAGE' };
  }

  if (ascii.slice(0, 4) === 'RIFF') {
    const form = ascii.slice(8, 12);
    if (form === 'WEBP') return { mime: 'image/webp', kind: 'IMAGE' };
    if (form === 'WAVE') return { mime: 'audio/wav', kind: 'AUDIO' };
  }

  if (ascii.slice(4, 8) === 'ftyp') {
    const brand = ascii.slice(8, 12);
    if (brand === 'avif' || brand === 'avis') return { mime: 'image/avif', kind: 'IMAGE' };
    if (['M4A ', 'mp42', 'isom', 'iso2', 'qt  '].includes(brand)) {
      return { mime: 'audio/mp4', kind: 'AUDIO' };
    }
  }

  if (ascii.startsWith('OggS')) return { mime: 'audio/ogg', kind: 'AUDIO' };
  if (ascii.startsWith('fLaC')) return { mime: 'audio/flac', kind: 'AUDIO' };
  if (ascii.startsWith('ID3')) return { mime: 'audio/mpeg', kind: 'AUDIO' };

  if (startsWith(buffer, [0x1a, 0x45, 0xdf, 0xa3])) {
    return { mime: 'audio/webm', kind: 'AUDIO' };
  }

  // ADTS (AAC) usa sync de 12 bits; o frame MPEG usa 11 bits e layer != 0.
  // Checar AAC antes evita que 0xFFF1 seja lido como MPEG.
  if (buffer[0] === 0xff && ((buffer[1] ?? 0) & 0xf6) === 0xf0) {
    return { mime: 'audio/aac', kind: 'AUDIO' };
  }

  if (buffer[0] === 0xff && ((buffer[1] ?? 0) & 0xe0) === 0xe0 && ((buffer[1] ?? 0) & 0x06) !== 0) {
    return { mime: 'audio/mpeg', kind: 'AUDIO' };
  }

  return null;
}

const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/mp3': 'audio/mpeg',
  'audio/x-m4a': 'audio/mp4',
  'audio/x-flac': 'audio/flac',
};

export function normalizeMime(mime: string): string {
  const lower = mime.split(';')[0]?.trim().toLowerCase() ?? '';
  return MIME_ALIASES[lower] ?? lower;
}

export const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/flac',
  'audio/mp4',
  'audio/aac',
  'audio/webm',
]);

export function kindForMime(mime: string): AssetKind | null {
  const normalized = normalizeMime(mime);
  if (ALLOWED_IMAGE_MIMES.has(normalized)) return 'IMAGE';
  if (ALLOWED_AUDIO_MIMES.has(normalized)) return 'AUDIO';
  return null;
}

export function mimeMatches(declared: string, detected: string): boolean {
  return normalizeMime(declared) === normalizeMime(detected);
}

export const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/flac': 'flac',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/webm': 'webm',
};
