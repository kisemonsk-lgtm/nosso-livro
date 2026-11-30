'use client';

import { useCallback, useEffect, useState } from 'react';
import { SpreadCanvas } from '@/components/spread/spread-canvas';
import { bookSpreadToContent } from '@/components/spread/book-content';
import { Alert, Badge, Button, Dialog, Spinner } from '@/components/ui';
import type { BookSpread, BookView, BookWarning } from '@/server/services/book-service';
import { resolveLayout } from '@/server/layouts';
import { albumPath, api } from '../api';
import type { StepProps } from '../step-props';
import styles from '../wizard.module.css';

const ROLE_LABEL: Record<BookSpread['role'], string> = {
  opening: 'abertura',
  chapter: 'capítulo',
  body: 'miolo',
  closing: 'fechamento',
};

const WARNING_LABEL: Record<BookWarning, string> = {
  empty_album: 'O álbum ainda não tem conteúdo suficiente para compor.',
  truncated: 'Alguns textos foram cortados para caber nos spreads.',
  adjacent_repeat: 'Dois spreads vizinhos usam o mesmo layout.',
  closing_truncated: 'O fechamento foi simplificado para caber no livro.',
  missing_media: 'Alguma mídia não pôde ser assinada e aparece sem imagem.',
};

export function BookStep({ credentials, wizard, refresh, notify }: StepProps) {
  const [book, setBook] = useState<BookView | null>(null);
  const [loading, setLoading] = useState(true);
  const [composing, setComposing] = useState(false);
  const [retrospective, setRetrospective] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const step = wizard.state.steps.find((entry) => entry.id === 'book');
  const blocker = step?.blockers[0];

  const loadBook = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<{ book: BookView }>(
        credentials,
        albumPath(credentials, `/book?retrospective=${retrospective ? '1' : '0'}`),
      );
      setBook(data.book);
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível carregar o livro.',
      });
    } finally {
      setLoading(false);
    }
  }, [credentials, notify, retrospective]);

  useEffect(() => {
    void loadBook();
  }, [loadBook]);

  async function compose(replace: boolean) {
    setComposing(true);
    try {
      const result = await api<{
        book: BookView;
        created: { spreads: number; letters: number; tracks: number; retrospective: number };
      }>(credentials, albumPath(credentials, '/book/compose'), {
        method: 'POST',
        body: JSON.stringify({ replace, retrospective }),
      });
      setBook(result.book);
      setConfirmOpen(false);
      await refresh();
      notify({
        tone: 'success',
        text: `Livro composto: ${result.created.spreads} spreads, ${result.created.letters} cartas e ${result.created.tracks} faixas.`,
      });
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível compor o livro.',
      });
    } finally {
      setComposing(false);
    }
  }

  function requestCompose() {
    if (book?.mode === 'stored') {
      setConfirmOpen(true);
      return;
    }
    void compose(false);
  }

  const stored = book?.mode === 'stored';

  return (
    <div>
      {blocker ? (
        <Alert tone="warning" title="Livro ainda não composto">
          {blocker.message}
        </Alert>
      ) : null}

      <section className={styles.panel} aria-labelledby="book-summary">
        <div className={styles.panelHead}>
          <div>
            <h3 id="book-summary" className={styles.panelTitle}>
              Composição
            </h3>
            <p className={styles.panelHint}>
              A engine distribui fotos, cartas, datas e música em spreads. A prévia não salva; a
              composição grava os spreads no álbum.
            </p>
          </div>
          {book ? (
            <Badge tone={stored ? 'success' : 'neutral'}>
              {stored ? 'livro composto' : 'prévia em memória'}
            </Badge>
          ) : null}
        </div>

        {loading ? (
          <Spinner label="Montando prévia do livro…" />
        ) : book ? (
          <>
            <dl className={styles.bookStats}>
              <div className={styles.stat}>
                <dt>spreads</dt>
                <dd>{book.stats.spreads}</dd>
              </div>
              <div className={styles.stat}>
                <dt>fotos</dt>
                <dd>{book.stats.photos}</dd>
              </div>
              <div className={styles.stat}>
                <dt>cartas</dt>
                <dd>{book.stats.letters}</dd>
              </div>
              <div className={styles.stat}>
                <dt>faixas</dt>
                <dd>{book.stats.tracks}</dd>
              </div>
              <div className={styles.stat}>
                <dt>retrospectiva</dt>
                <dd>{book.stats.retrospective}</dd>
              </div>
              <div className={styles.stat}>
                <dt>texto</dt>
                <dd>{book.stats.textCharacters.toLocaleString('pt-BR')}</dd>
              </div>
            </dl>

            {book.warnings.length > 0 ? (
              <ul className={styles.warnings}>
                {book.warnings.map((warning) => (
                  <li key={warning} className={styles.warningItem}>
                    {WARNING_LABEL[warning]}
                  </li>
                ))}
              </ul>
            ) : null}

            <label
              className={styles.small}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.9rem' }}
            >
              <input
                type="checkbox"
                checked={retrospective}
                onChange={(event) => setRetrospective(event.target.checked)}
              />
              Incluir retrospectiva (linha do tempo, resumo e estatísticas)
            </label>

            <div className={styles.actions}>
              <Button
                type="button"
                onClick={requestCompose}
                loading={composing}
                disabled={composing}
              >
                {stored ? 'Recompor livro' : 'Compor livro'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void loadBook()}
                disabled={loading}
              >
                Atualizar prévia
              </Button>
              {stored ? (
                <span className={`${styles.small} ${styles.muted}`}>
                  Recompor substitui os spreads atuais e recria as cartas anexadas.
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <p className={styles.empty}>Não foi possível carregar a prévia do livro.</p>
        )}
      </section>

      {book && book.spreads.length > 0 ? (
        <section className={styles.panel} aria-labelledby="book-spreads">
          <div className={styles.panelHead}>
            <div>
              <h3 id="book-spreads" className={styles.panelTitle}>
                Spreads
              </h3>
              <p className={styles.panelHint}>
                Cada spread usa um dos 34 layouts. A prévia mostra o conteúdo real do álbum.
              </p>
            </div>
            <Badge tone="neutral">{book.spreads.length}</Badge>
          </div>

          <div className={styles.bookGrid}>
            {book.spreads.map((spread) => {
              const layout = resolveLayout(spread.layoutId);
              return (
                <article key={spread.id} className={styles.bookCard}>
                  <div className={styles.bookCardHead}>
                    <span>{String(spread.index + 1).padStart(2, '0')}</span>
                    <span>{ROLE_LABEL[spread.role]}</span>
                    <span>{layout.id}</span>
                  </div>
                  <SpreadCanvas
                    layout={layout}
                    content={bookSpreadToContent(spread)}
                    theme={book.themeKey}
                  />
                  <p className={styles.bookCardFoot}>
                    {layout.name} · {spread.photos.length} foto
                    {spread.photos.length === 1 ? '' : 's'}
                    {spread.letter ? ' · carta' : spread.quote ? ' · citação' : ''}
                    {spread.audio ? ' · áudio' : ''}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Substituir o livro atual?"
        description="Os spreads e as cartas anexadas serão recriados a partir do acervo. Esta ação não pode ser desfeita."
        footer={
          <div className={styles.copyRow}>
            <Button type="button" variant="secondary" onClick={() => setConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => void compose(true)}
              loading={composing}
            >
              Substituir e recompor
            </Button>
          </div>
        }
      >
        <p className={styles.small}>
          A abertura, o miolo e o fechamento serão recalculados. Se você editou spreads manualmente,
          essas edições serão perdidas.
        </p>
      </Dialog>
    </div>
  );
}
