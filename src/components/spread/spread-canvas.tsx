import type { CSSProperties } from 'react';
import { resolveTheme, themeVariables } from '@/design/tokens';
import type { LayoutSlot, SpreadContent, SpreadLayout, SpreadPhoto } from '@/server/layouts';
import styles from './spread-canvas.module.css';

export interface SpreadCanvasProps {
  layout: SpreadLayout;
  content: SpreadContent;
  theme?: string;
  className?: string;
  /** A impressão força `eager` para não deixar fotos fora do PDF. */
  loading?: 'lazy' | 'eager';
}

function photoStyle(photo: SpreadPhoto | undefined): CSSProperties {
  if (photo?.tone) return { background: photo.tone };
  return {
    background:
      'linear-gradient(135deg, color-mix(in srgb, var(--accent) 28%, var(--paper)), color-mix(in srgb, var(--ink) 16%, var(--paper-deep)))',
  };
}

function PhotoSlot({
  photo,
  loading,
}: {
  photo: SpreadPhoto | undefined;
  loading: 'lazy' | 'eager';
}) {
  if (photo?.url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img className={styles.photo} src={photo.url} alt={photo.alt} loading={loading} />
    );
  }

  return (
    <div
      className={styles.photoFallback}
      style={photoStyle(photo)}
      role="img"
      aria-label={photo?.alt ?? 'Espaço reservado para foto'}
    />
  );
}

function Waveform({ seed }: { seed: string }) {
  const bars = Array.from({ length: 28 }, (_, index) => {
    const code = seed.charCodeAt(index % Math.max(seed.length, 1)) || 64;
    return 18 + ((code * (index + 7)) % 78);
  });

  return (
    <div className={styles.wave} aria-hidden="true">
      {bars.map((height, index) => (
        <span key={index} style={{ height: `${height}%` }} />
      ))}
    </div>
  );
}

function SlotContent({
  slot,
  content,
  photo,
  loading,
}: {
  slot: LayoutSlot;
  content: SpreadContent;
  photo: SpreadPhoto | undefined;
  loading: 'lazy' | 'eager';
}) {
  if (slot.kind === 'photo') return <PhotoSlot photo={photo} loading={loading} />;

  if (slot.kind === 'text') {
    return (
      <div className={styles.textSlot}>
        {content.title ? <h3 className={styles.title}>{content.title}</h3> : null}
        {content.body ? <p className={styles.body}>{content.body}</p> : null}
      </div>
    );
  }

  if (slot.kind === 'letter') {
    return (
      <div className={styles.letterSlot}>
        {content.letter?.title ? (
          <p className={styles.letterTitle}>{content.letter.title}</p>
        ) : null}
        <p className={styles.letterBody}>{content.letter?.body ?? content.body}</p>
      </div>
    );
  }

  if (slot.kind === 'quote') {
    return (
      <div className={styles.quoteSlot}>
        <blockquote className={styles.quote}>
          {content.quote?.text ?? content.body ?? '“Uma frase para guardar.”'}
        </blockquote>
        {content.quote?.attribution ? (
          <p className={styles.attribution}>— {content.quote.attribution}</p>
        ) : null}
      </div>
    );
  }

  if (slot.kind === 'caption') {
    return (
      <p className={styles.caption}>
        {content.caption ?? content.photos[0]?.caption ?? content.date ?? ''}
      </p>
    );
  }

  if (slot.kind === 'date') {
    return (
      <div className={styles.dateSlot}>
        <span className={styles.date}>{content.date ?? '2019'}</span>
      </div>
    );
  }

  if (slot.kind === 'audio') {
    const audio = content.audio;
    const title = audio?.title ?? 'Nossa música';
    const subtitle = audio?.subtitle ?? 'player do álbum';

    return (
      <div className={styles.audioSlot}>
        <span className={styles.audioLabel}>faixa</span>
        <strong className={styles.audioTitle}>{title}</strong>
        <span className={styles.audioSubtitle}>{subtitle}</span>
        {audio?.url ? (
          <audio
            className={styles.audioPlayer}
            controls
            preload="none"
            src={audio.url}
            aria-label={`Ouvir ${title}`}
          >
            Seu navegador não reproduz áudio. Baixe o trecho em{' '}
            <a href={audio.url}>arquivo de áudio</a>.
          </audio>
        ) : (
          <Waveform seed={title} />
        )}
        {audio?.license ? (
          <span className={styles.audioCredit}>
            {audio.credit ? `${audio.credit} · ` : ''}
            {audio.licenseUrl ? (
              <a href={audio.licenseUrl} target="_blank" rel="noreferrer">
                {audio.license}
              </a>
            ) : (
              audio.license
            )}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className={styles.ornamentSlot} aria-hidden="true">
      <span>✦</span>
    </div>
  );
}

/**
 * Renderizador único dos 34 layouts. O layout é dado, não componente: o mesmo
 * código serve para o laboratório, o editor e a página pública.
 */
export function SpreadCanvas({
  layout,
  content,
  theme = 'papel',
  className,
  loading = 'lazy',
}: SpreadCanvasProps) {
  const resolved = resolveTheme(theme);
  let photoIndex = 0;

  return (
    <div
      className={[styles.canvas, className].filter(Boolean).join(' ')}
      data-layout={layout.id}
      data-family={layout.family}
      style={
        {
          ...themeVariables(resolved),
          colorScheme: resolved.colorScheme,
          gridTemplateColumns: layout.grid.columns,
          gridTemplateRows: layout.grid.rows,
          gridTemplateAreas: layout.grid.areas.map((row) => `"${row}"`).join(' '),
        } as CSSProperties
      }
    >
      {layout.slots.map((slot) => {
        const photo = slot.kind === 'photo' ? content.photos[photoIndex++] : undefined;
        return (
          <div
            key={slot.id}
            className={[styles.slot, styles[`slot_${slot.kind}`]].filter(Boolean).join(' ')}
            style={{ gridArea: slot.area }}
          >
            <SlotContent slot={slot} content={content} photo={photo} loading={loading} />
          </div>
        );
      })}
    </div>
  );
}
