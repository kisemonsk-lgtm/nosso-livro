import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { processImage } from '@/server/media/image-processor';

async function sourceImage(width = 1200, height = 800): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 190, g: 120, b: 70 },
    },
  })
    .jpeg({ quality: 90 })
    .withMetadata({ orientation: 1 })
    .toBuffer();
}

describe('processImage', () => {
  it('gera variantes nos três formatos e remove metadados', async () => {
    const input = await sourceImage();
    const result = await processImage(input, {
      widths: [320, 640],
      formats: ['avif', 'webp', 'jpeg'],
    });

    expect(result.width).toBe(1200);
    expect(result.height).toBe(800);
    expect(result.variants).toHaveLength(6);
    expect(new Set(result.variants.map((variant) => variant.label))).toEqual(
      new Set(['320', '640']),
    );
    expect(new Set(result.variants.map((variant) => variant.format))).toEqual(
      new Set(['avif', 'webp', 'jpeg']),
    );

    for (const variant of result.variants) {
      expect(variant.data.length).toBeGreaterThan(0);
      expect(variant.width).toBeLessThanOrEqual(640);

      const metadata = await sharp(variant.data).metadata();
      expect(metadata.exif).toBeUndefined();
      expect(metadata.orientation).toBeUndefined();
    }

    expect(result.blurhash.length).toBeGreaterThan(10);
    expect(result.phash).toMatch(/^[a-f0-9]{16}$/);
  });

  it('não aumenta imagens menores que a maior largura', async () => {
    const input = await sourceImage(500, 300);
    const result = await processImage(input, {
      widths: [320, 640, 1280],
      formats: ['webp'],
    });

    expect(result.variants.map((variant) => variant.label)).toEqual(['320']);
  });

  it('aplica orientação EXIF e remove o EXIF', async () => {
    const input = await sharp({
      create: { width: 800, height: 600, channels: 3, background: '#888' },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const result = await processImage(input, { widths: [320], formats: ['jpeg'] });
    const variant = result.variants[0];

    expect(variant).toBeTruthy();
    expect(variant?.width).toBe(320);
    expect(variant?.height).toBeGreaterThan(320);

    const metadata = await sharp(variant?.data).metadata();
    expect(metadata.orientation).toBeUndefined();
    expect(metadata.exif).toBeUndefined();
  });
});
