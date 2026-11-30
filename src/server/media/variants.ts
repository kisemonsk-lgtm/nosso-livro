import type { AssetVariantRecord } from '../domain';

/**
 * Prefere WebP perto de 1280 px; sem WebP, usa a maior variante disponível.
 * A escolha é determinística para o mesmo conjunto de variantes.
 */
export function chooseVariant(variants: AssetVariantRecord[]): AssetVariantRecord | null {
  if (variants.length === 0) return null;

  const webp = variants.filter((variant) => variant.format.toLowerCase() === 'webp');
  const pool = webp.length > 0 ? webp : variants;

  return pool.reduce((best, variant) => {
    if (webp.length > 0) {
      const distance = Math.abs((variant.width ?? 0) - 1280);
      const bestDistance = Math.abs((best.width ?? 0) - 1280);
      return distance < bestDistance ? variant : best;
    }

    return (variant.width ?? 0) > (best.width ?? 0) ? variant : best;
  });
}
