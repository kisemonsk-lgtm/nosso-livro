import { describe, expect, it } from 'vitest';
import { MUSIC_CATALOG } from '@/server/music/catalog';

describe('catálogo de música', () => {
  it('tem faixas únicas, com licença, duração e chave de áudio', () => {
    expect(MUSIC_CATALOG.length).toBeGreaterThanOrEqual(4);

    const keys = new Set(MUSIC_CATALOG.map((track) => track.audioKey));
    expect(keys.size).toBe(MUSIC_CATALOG.length);

    for (const track of MUSIC_CATALOG) {
      expect(track.title.trim()).not.toBe('');
      expect(track.artist.trim()).not.toBe('');
      expect(track.license.trim()).not.toBe('');
      expect(track.licenseUrl).toMatch(/^https:\/\//);
      expect(track.audioKey).toMatch(/^music\/catalog\/.+\.m4a$/);
      expect(track.durationMs).toBeGreaterThan(30_000);
    }
  });
});
