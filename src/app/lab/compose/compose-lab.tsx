'use client';

import { useMemo, useState } from 'react';
import { SpreadCanvas } from '@/components/spread/spread-canvas';
import { Badge, Button, Field, Input, ThemeScope } from '@/components/ui';
import { composeAlbum, type ComposeAlbumInput } from '@/server/compose';
import { resolveLayout, type SpreadContent } from '@/server/layouts';
import styles from './compose.module.css';

const PHOTOS = Array.from({ length: 12 }, (_, index) => ({
  id: `p${index + 1}`,
  alt: `Foto ${index + 1} do álbum de exemplo`,
  caption: `Legenda ${index + 1}`,
  width: index % 5 === 0 ? 2400 : 1200,
  height: index % 5 === 0 ? 900 : 1600,
  tone: [
    'linear-gradient(135deg, #c98b6b, #8c3b2e)',
    'linear-gradient(135deg, #8aa37b, #3f5a3c)',
    'linear-gradient(135deg, #8fb9c9, #356b7d)',
    'linear-gradient(135deg, #d8a45f, #5c3a2e)',
    'linear-gradient(135deg, #d9a6a0, #8f4e4a)',
    'linear-gradient(135deg, #c7b7a3, #6b5b4b)',
  ][index % 6],
}));

const SAMPLE: ComposeAlbumInput = {
  title: 'O verão em que aprendemos a ficar',
  sections: [
    {
      id: 's1',
      title: 'A casa',
      date: '2019',
      photos: PHOTOS.slice(0, 5),
      text: 'A casa tinha uma varanda pequena e um ventilador que rangia. A gente acordava cedo sem precisar de despertador, tomava café olhando o mar e deixava o dia acontecer. Não havia plano melhor do que esse. O verão era comprido e a gente acreditava que ia durar para sempre.',
    },
    {
      id: 's2',
      title: 'A praia',
      date: '2020',
      photos: PHOTOS.slice(5, 9),
      quote: {
        text: 'Ficar também é uma forma de ir embora com alguém.',
        attribution: 'Marina',
      },
    },
    {
      id: 's3',
      title: 'Depois',
      photos: PHOTOS.slice(9, 12),
      letter:
        'Se um dia você abrir este livro sem mim por perto, quero que saiba que a casa era pequena, mas cabia tudo. Cabia o café das seis, o barulho do mar, a sua risada na cozinha e o meu medo de que aquilo acabasse. Não acabou: virou página.',
    },
  ],
  closing: {
    title: 'Colofão',
    body: 'Feito entre o mar e a casa, com doze fotos e três capítulos de memória.',
  },
};

const ROLE_LABEL = {
  opening: 'abertura',
  chapter: 'capítulo',
  body: 'miolo',
  closing: 'fechamento',
} as const;

function toContent(spread: ReturnType<typeof composeAlbum>['spreads'][number]): SpreadContent {
  return {
    photos: spread.photos,
    title: spread.title,
    body: spread.text,
    letter: spread.letter ? { body: spread.letter } : undefined,
    quote: spread.quote,
    date: spread.date,
  };
}

export function ComposeLab() {
  const [seed, setSeed] = useState('ana');
  const [draft, setDraft] = useState('ana');
  const album = useMemo(() => composeAlbum(SAMPLE, { seed }), [seed]);

  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório · Etapa 5</p>
        <h1 className={styles.title}>
          Auto-<em>composição</em>
        </h1>
        <p className={styles.lede}>
          A mesma história, sementes diferentes. A abertura e o fechamento ficam; o miolo escolhe
          layouts por quantidade de fotos, orientação e texto.
        </p>

        <form
          className={styles.controls}
          onSubmit={(event) => {
            event.preventDefault();
            setSeed(draft.trim() || 'ana');
          }}
        >
          <Field id="seed" label="Seed" hint="Mesma seed, mesmo livro. Troque para variar o miolo.">
            <Input id="seed" value={draft} onChange={(event) => setDraft(event.target.value)} />
          </Field>
          <Button type="submit">Compor</Button>
          <div className={styles.quick}>
            {['ana', 'bruno', 'carla'].map((option) => (
              <button
                key={option}
                type="button"
                className={styles.quickButton}
                onClick={() => {
                  setDraft(option);
                  setSeed(option);
                }}
              >
                {option}
              </button>
            ))}
          </div>
        </form>

        <dl className={styles.stats}>
          <div>
            <dt>spreads</dt>
            <dd>{album.stats.spreads}</dd>
          </div>
          <div>
            <dt>fotos</dt>
            <dd>{album.stats.photos}</dd>
          </div>
          <div>
            <dt>texto</dt>
            <dd>{album.stats.textCharacters.toLocaleString('pt-BR')} caracteres</dd>
          </div>
          <div>
            <dt>famílias</dt>
            <dd>{album.stats.families.length}</dd>
          </div>
        </dl>

        {album.warnings.length > 0 ? (
          <div className={styles.warnings}>
            {album.warnings.map((warning) => (
              <Badge key={warning} tone="warning">
                {warning}
              </Badge>
            ))}
          </div>
        ) : null}
      </header>

      <section className={styles.grid} aria-label={`Composição com seed ${album.seed}`}>
        {album.spreads.map((spread) => {
          const layout = resolveLayout(spread.layoutId);
          return (
            <article key={spread.id} className={styles.card}>
              <div className={styles.cardHead}>
                <span className={styles.index}>{String(spread.index + 1).padStart(2, '0')}</span>
                <span className={styles.role}>{ROLE_LABEL[spread.role]}</span>
                <span className={styles.layoutId}>{layout.id}</span>
              </div>
              <SpreadCanvas layout={layout} content={toContent(spread)} />
              <div className={styles.cardFoot}>
                <strong>{layout.name}</strong>
                <span>
                  {spread.photos.length} foto{spread.photos.length === 1 ? '' : 's'} ·{' '}
                  {spread.text?.length ?? spread.letter?.length ?? spread.quote?.text.length ?? 0}{' '}
                  caracteres
                </span>
              </div>
            </article>
          );
        })}
      </section>

      <footer className={styles.footer}>
        <p>
          Motor em <code>src/server/compose.ts</code>. Determinístico por seed; a mesma entrada
          produz sempre o mesmo livro.
        </p>
      </footer>
    </ThemeScope>
  );
}
