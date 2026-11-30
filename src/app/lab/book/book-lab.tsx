'use client';

import { useState } from 'react';
import { SpreadCanvas } from '@/components/spread/spread-canvas';
import { Alert, Badge, Button, Field, Input, ThemeScope, fieldDescribedBy } from '@/components/ui';
import type { BookSpread, BookView } from '@/server/services/book-service';
import { resolveLayout, type SpreadContent } from '@/server/layouts';
import styles from './book.module.css';

const ROLE_LABEL = {
  opening: 'abertura',
  chapter: 'capítulo',
  body: 'miolo',
  closing: 'fechamento',
} as const;

const WARNING_LABEL: Record<string, string> = {
  empty_album: 'álbum vazio',
  truncated: 'cortado no limite',
  adjacent_repeat: 'layout repetido',
  closing_truncated: 'colofão cortado',
  missing_media: 'mídia ausente',
};

const TONES = [
  'linear-gradient(135deg, #c98b6b, #8c3b2e)',
  'linear-gradient(135deg, #8aa37b, #3f5a3c)',
  'linear-gradient(135deg, #8fb9c9, #356b7d)',
  'linear-gradient(135deg, #d8a45f, #5c3a2e)',
  'linear-gradient(135deg, #d9a6a0, #8f4e4a)',
  'linear-gradient(135deg, #c7b7a3, #6b5b4b)',
];

function toContent(spread: BookSpread): SpreadContent {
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
      ? { title: spread.letter.title ?? undefined, body: spread.letter.body }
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

async function errorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: string; error?: string };
    return payload.message ?? payload.error ?? `Erro ${response.status}.`;
  } catch {
    return `Erro ${response.status}.`;
  }
}

export function BookLab() {
  const [albumId, setAlbumId] = useState('');
  const [token, setToken] = useState('');
  const [seed, setSeed] = useState('');
  const [replace, setReplace] = useState(false);
  const [retrospective, setRetrospective] = useState(false);
  const [book, setBook] = useState<BookView | null>(null);
  const [message, setMessage] = useState<{
    tone: 'info' | 'success' | 'danger';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = Boolean(albumId.trim() && token.trim());

  async function preview() {
    if (!ready) return;
    setBusy(true);
    setMessage({ tone: 'info', text: 'Montando a pré-visualização…' });

    try {
      const params = new URLSearchParams();
      if (seed.trim()) params.set('seed', seed.trim());
      if (retrospective) params.set('retrospective', '1');
      const query = params.toString() ? `?${params.toString()}` : '';
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/book${query}`,
        { headers: { authorization: `Bearer ${token.trim()}` } },
      );

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const data = (await response.json()) as { book: BookView };
      setBook(data.book);
      setMessage({
        tone: 'success',
        text:
          data.book.mode === 'stored'
            ? `Livro salvo: ${data.book.spreads.length} spreads.`
            : `Composição em memória: ${data.book.spreads.length} spreads. Nada foi salvo ainda.`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function compose() {
    if (!ready) return;
    setBusy(true);
    setMessage({ tone: 'info', text: 'Aplicando a composição…' });

    try {
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/book/compose`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${token.trim()}`,
          },
          body: JSON.stringify({
            seed: seed.trim() || undefined,
            replace,
            retrospective,
          }),
        },
      );

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const data = (await response.json()) as {
        book: BookView;
        created: {
          spreads: number;
          letters: number;
          tracks: number;
          retrospective: number;
          replaced: number;
        };
      };
      setBook(data.book);
      setMessage({
        tone: 'success',
        text: `${data.created.spreads} spreads, ${data.created.letters} cartas anexadas, ${data.created.tracks} faixas e ${data.created.retrospective} spreads de retrospectiva${
          data.created.replaced > 0 ? `; ${data.created.replaced} spreads antigos substituídos` : ''
        }.`,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <ThemeScope theme={book?.themeKey ?? 'papel'} className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório · Etapa 6</p>
        <h1 className={styles.title}>
          Engine do <em>livro</em>
        </h1>
        <p className={styles.lede}>
          A pré-visualização compõe a partir das fotos prontas e das cartas do álbum. Aplicar grava
          spreads e cartas de verdade; substituir apaga o livro anterior antes de recriar.
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="book-credentials">
        <h2 id="book-credentials" className={styles.panelTitle}>
          Álbum
        </h2>
        <div className={styles.fields}>
          <Field id="book-album" label="albumId" hint="O id devolvido na criação do álbum.">
            <Input
              id="book-album"
              value={albumId}
              onChange={(event) => setAlbumId(event.target.value)}
              placeholder="clx…"
              autoComplete="off"
            />
          </Field>
          <Field id="book-token" label="editToken" hint="Bearer exibido uma única vez.">
            <Input
              id="book-token"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="edt_…"
              autoComplete="off"
            />
          </Field>
          <Field
            id="book-seed"
            label="Seed"
            hint="Opcional. Mesma seed, mesmo miolo; vazio usa a seed do álbum."
          >
            <Input
              id="book-seed"
              value={seed}
              onChange={(event) => setSeed(event.target.value)}
              placeholder="ana"
              aria-describedby={fieldDescribedBy('book-seed', { hint: true })}
            />
          </Field>
        </div>

        <div className={styles.actions}>
          <Button type="button" onClick={preview} disabled={!ready || busy} loading={busy}>
            Pré-visualizar
          </Button>
          <Button type="button" variant="secondary" onClick={compose} disabled={!ready || busy}>
            Compor e salvar
          </Button>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={replace}
              onChange={(event) => setReplace(event.target.checked)}
            />
            Substituir spreads existentes
          </label>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={retrospective}
              onChange={(event) => setRetrospective(event.target.checked)}
            />
            Incluir retrospectiva
          </label>
        </div>
        <p className={styles.hint}>
          A retrospectiva entra na próxima composição. Para um livro já salvo, marque também
          &quot;Substituir spreads existentes&quot;.
        </p>

        {message ? (
          <Alert tone={message.tone} className={styles.message}>
            {message.text}
          </Alert>
        ) : null}
      </section>

      {book ? (
        <>
          <dl className={styles.stats}>
            <div>
              <dt>modo</dt>
              <dd>{book.mode === 'stored' ? 'salvo' : 'prévia'}</dd>
            </div>
            <div>
              <dt>spreads</dt>
              <dd>{book.stats.spreads}</dd>
            </div>
            <div>
              <dt>fotos</dt>
              <dd>{book.stats.photos}</dd>
            </div>
            <div>
              <dt>cartas</dt>
              <dd>{book.stats.letters}</dd>
            </div>
            <div>
              <dt>faixas</dt>
              <dd>{book.stats.tracks}</dd>
            </div>
            <div>
              <dt>retrospectiva</dt>
              <dd>{book.stats.retrospective}</dd>
            </div>
            <div>
              <dt>texto</dt>
              <dd>{book.stats.textCharacters.toLocaleString('pt-BR')} caracteres</dd>
            </div>
            <div>
              <dt>seed</dt>
              <dd className={styles.seed}>{book.seed}</dd>
            </div>
          </dl>

          {book.warnings.length > 0 ? (
            <div className={styles.warnings}>
              {book.warnings.map((warning) => (
                <Badge key={warning} tone="warning">
                  {WARNING_LABEL[warning] ?? warning}
                </Badge>
              ))}
            </div>
          ) : null}

          {book.retrospective ? (
            <section className={styles.retrospective} aria-labelledby="book-retrospective">
              <p className={styles.retrospectiveRange}>{book.retrospective.range.label}</p>
              <h2 id="book-retrospective" className={styles.retrospectiveTitle}>
                Retrospectiva
              </h2>
              <p className={styles.retrospectiveText}>{book.retrospective.summary}</p>
              <p className={styles.retrospectiveMeta}>
                {book.retrospective.stats.photos} fotos · {book.retrospective.stats.letters} cartas
                · {book.retrospective.stats.tracks} músicas ·{' '}
                {book.retrospective.stats.words.toLocaleString('pt-BR')} palavras
              </p>
            </section>
          ) : null}

          <section className={styles.grid} aria-label={`Livro com ${book.spreads.length} spreads`}>
            {book.spreads.map((spread) => {
              const layout = resolveLayout(spread.layoutId);
              return (
                <article key={spread.id} className={styles.card}>
                  <div className={styles.cardHead}>
                    <span className={styles.index}>
                      {String(spread.index + 1).padStart(2, '0')}
                    </span>
                    <span className={styles.role}>{ROLE_LABEL[spread.role]}</span>
                    <span className={styles.layoutId}>{layout.id}</span>
                  </div>
                  <SpreadCanvas layout={layout} content={toContent(spread)} theme={book.themeKey} />
                  <div className={styles.cardFoot}>
                    <strong>{layout.name}</strong>
                    <span>
                      {spread.photos.length} foto{spread.photos.length === 1 ? '' : 's'} ·{' '}
                      {spread.letter ? 'carta' : spread.quote ? 'citação' : 'sem texto longo'}
                    </span>
                  </div>
                </article>
              );
            })}
          </section>
        </>
      ) : (
        <p className={styles.empty}>
          Informe um álbum e um editToken para ver o livro. Se ainda não houver spreads salvos, a
          prévia compõe a partir das fotos READY e das cartas existentes.
        </p>
      )}

      <footer className={styles.footer}>
        <p>
          Serviço em <code>src/server/services/book-service.ts</code>. Fotos usam variantes
          assinadas; spreads e cartas são persistidos pelo mesmo store do resto da API.
        </p>
      </footer>
    </ThemeScope>
  );
}
