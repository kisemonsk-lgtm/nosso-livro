import { describe, expect, it } from 'vitest';
import {
  EXTENSION_BY_MIME,
  kindForMime,
  mimeMatches,
  normalizeMime,
  sniff,
} from '@/server/media/sniff';

function pad(head: Buffer): Buffer {
  return Buffer.concat([head, Buffer.alloc(64)]);
}

describe('sniff', () => {
  const cases: Array<[string, Buffer]> = [
    ['image/jpeg', pad(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))],
    ['image/png', pad(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
    ['image/gif', pad(Buffer.from('GIF89a'))],
    ['image/webp', pad(Buffer.from('RIFF0000WEBP'))],
    ['audio/wav', pad(Buffer.from('RIFF0000WAVE'))],
    ['image/avif', pad(Buffer.from('0000ftypavif'))],
    ['audio/mp4', pad(Buffer.from('0000ftypM4A '))],
    ['audio/ogg', pad(Buffer.from('OggS0000'))],
    ['audio/flac', pad(Buffer.from('fLaC0000'))],
    ['audio/mpeg', pad(Buffer.from('ID3'))],
    ['audio/mpeg', pad(Buffer.from([0xff, 0xfb, 0x90, 0x00]))],
    ['audio/webm', pad(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))],
    ['audio/aac', pad(Buffer.from([0xff, 0xf1, 0x50, 0x80]))],
  ];

  for (const [mime, buffer] of cases) {
    it(`reconhece ${mime}`, () => {
      expect(sniff(buffer)?.mime).toBe(mime);
    });
  }

  it('rejeita texto e buffer curto', () => {
    expect(sniff(Buffer.from('isto não é uma imagem, é texto puro'))).toBeNull();
    expect(sniff(Buffer.from('curto'))).toBeNull();
  });

  it('separa imagem de áudio', () => {
    expect(sniff(pad(Buffer.from([0xff, 0xd8, 0xff, 0xe0])))?.kind).toBe('IMAGE');
    expect(sniff(pad(Buffer.from('OggS0000')))?.kind).toBe('AUDIO');
  });
});

describe('mime helpers', () => {
  it('normaliza aliases', () => {
    expect(normalizeMime('image/jpg')).toBe('image/jpeg');
    expect(normalizeMime('audio/x-wav')).toBe('audio/wav');
    expect(normalizeMime('IMAGE/PNG; charset=x')).toBe('image/png');
  });

  it('define o kind permitido', () => {
    expect(kindForMime('image/avif')).toBe('IMAGE');
    expect(kindForMime('audio/mp4')).toBe('AUDIO');
    expect(kindForMime('video/mp4')).toBeNull();
    expect(kindForMime('application/pdf')).toBeNull();
  });

  it('compara MIME declarado e detectado', () => {
    expect(mimeMatches('image/jpg', 'image/jpeg')).toBe(true);
    expect(mimeMatches('image/png', 'image/jpeg')).toBe(false);
  });

  it('tem extensão para todo MIME aceito', () => {
    for (const mime of ['image/jpeg', 'image/png', 'audio/mpeg', 'audio/mp4']) {
      expect(EXTENSION_BY_MIME[mime]).toBeTruthy();
    }
  });
});
