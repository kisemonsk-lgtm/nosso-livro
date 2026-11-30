import sharp, { type OutputInfo, type Sharp } from 'sharp';
import { encode as encodeBlurhash } from 'blurhash';
import { phashFromGray } from './phash';

export type ImageFormat = 'avif' | 'webp' | 'jpeg';

export interface ImageVariant {
  label: string;
  format: ImageFormat;
  data: Buffer;
  width: number;
  height: number;
}

export interface ImageProcessResult {
  width: number;
  height: number;
  blurhash: string;
  phash: string;
  variants: ImageVariant[];
}

export const DEFAULT_IMAGE_WIDTHS = [320, 640, 960, 1280, 1600, 1920, 2560];
export const DEFAULT_IMAGE_FORMATS: ImageFormat[] = ['avif', 'webp', 'jpeg'];

const FORMAT_OPTIONS = {
  avif: { quality: 55, effort: 4 },
  webp: { quality: 80, effort: 4 },
  jpeg: { quality: 82, mozjpeg: true },
} as const;

function encodeVariant(
  pipeline: Sharp,
  format: ImageFormat,
): Promise<{ data: Buffer; info: OutputInfo }> {
  if (format === 'avif')
    return pipeline.avif(FORMAT_OPTIONS.avif).toBuffer({ resolveWithObject: true });
  if (format === 'webp')
    return pipeline.webp(FORMAT_OPTIONS.webp).toBuffer({ resolveWithObject: true });
  return pipeline.jpeg(FORMAT_OPTIONS.jpeg).toBuffer({ resolveWithObject: true });
}

export interface ProcessImageOptions {
  widths?: number[];
  formats?: ImageFormat[];
}

/**
 * Gera variantes sem metadados. `rotate()` aplica a orientação EXIF e o sharp
 * não copia EXIF/GPS/XMP por padrão — o resultado é limpo por construção.
 */
export async function processImage(
  buffer: Buffer,
  options: ProcessImageOptions = {},
): Promise<ImageProcessResult> {
  const widths = options.widths ?? DEFAULT_IMAGE_WIDTHS;
  const formats = options.formats ?? DEFAULT_IMAGE_FORMATS;

  const metadata = await sharp(buffer, { failOn: 'error' }).metadata();
  const orientation = metadata.orientation ?? 1;
  const rotated = orientation >= 5;
  const sourceWidth = (rotated ? metadata.height : metadata.width) ?? 0;
  const sourceHeight = (rotated ? metadata.width : metadata.height) ?? 0;

  if (!sourceWidth || !sourceHeight) {
    throw new Error('Imagem sem dimensões válidas.');
  }

  const usableWidths = widths.filter((width) => width <= sourceWidth);
  const targets = usableWidths.length > 0 ? usableWidths : [sourceWidth];

  const blurRaw = await sharp(buffer)
    .rotate()
    .resize(32, 32, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const blurhash = encodeBlurhash(
    new Uint8ClampedArray(blurRaw.data),
    blurRaw.info.width,
    blurRaw.info.height,
    4,
    3,
  );

  const gray = await sharp(buffer)
    .rotate()
    .resize(32, 32, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();

  const phash = phashFromGray(new Uint8Array(gray));

  const variants: ImageVariant[] = [];

  for (const width of targets) {
    const pipeline = sharp(buffer).rotate().resize({ width, withoutEnlargement: true });

    for (const format of formats) {
      const encoded = await encodeVariant(pipeline.clone(), format);

      variants.push({
        label: String(width),
        format,
        data: encoded.data,
        width: encoded.info.width,
        height: encoded.info.height,
      });
    }
  }

  return { width: sourceWidth, height: sourceHeight, blurhash, phash, variants };
}
