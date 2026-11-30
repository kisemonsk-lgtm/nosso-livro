import type { SpreadContent } from '@/server/layouts';
import type { BookSpread } from '@/server/services/book-service';

const TONES = [
  'color-mix(in srgb, var(--accent) 24%, var(--paper))',
  'color-mix(in srgb, var(--ink) 18%, var(--paper-deep))',
  'color-mix(in srgb, var(--accent) 12%, var(--paper-deep))',
  'color-mix(in srgb, var(--ink) 28%, var(--paper))',
];

/**
 * Converte um spread persistido para o contrato visual dos 34 layouts. Usado
 * pela prévia do wizard e pela página pública, para que as duas mostrem a
 * mesma composição.
 */
export function bookSpreadToContent(spread: BookSpread): SpreadContent {
  return {
    photos: spread.photos.map((photo, index) => ({
      id: photo.id,
      url: photo.url ?? undefined,
      alt: photo.alt,
      width: photo.width ?? undefined,
      height: photo.height ?? undefined,
      blurhash: photo.blurhash ?? undefined,
      tone: TONES[index % TONES.length],
    })),
    title: spread.title,
    body: spread.text,
    caption: spread.caption,
    letter: spread.letter
      ? {
          title: spread.letter.title ?? undefined,
          body: spread.letter.body,
        }
      : undefined,
    quote: spread.quote,
    date: spread.date,
    audio: spread.audio
      ? {
          title: spread.audio.title,
          subtitle: spread.audio.subtitle ?? undefined,
          url: spread.audio.url ?? undefined,
          credit: spread.audio.subtitle ?? undefined,
          license: spread.audio.license,
          licenseUrl: spread.audio.licenseUrl ?? undefined,
          startMs: spread.audio.startMs,
          endMs: spread.audio.endMs,
        }
      : undefined,
  };
}
