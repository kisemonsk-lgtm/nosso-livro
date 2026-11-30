'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Field, Input, ThemeScope } from '@/components/ui';
import type { RetrospectiveView } from '@/server/retrospective';
import styles from './retrospective.module.css';

const WARNING_LABEL: Record<string, string> = {
  empty_album: 'ainda sem memórias',
  no_photos: 'sem fotos',
  single_month: 'tudo no mesmo mês',
  missing_media: 'mídia ausente',
};

const KIND_LABEL: Record<string, string> = {
  album: 'começo',
  photo: 'foto',
  letter: 'carta',
  music: 'música',
  publication: 'publicação',
};

async function errorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: string; error?: string };
    return payload.message ?? payload.error ?? `Erro ${response.status}.`;
  } catch {
    return `Erro ${response.status}.`;
  }
}

export function RetrospectiveLab() {
  const [albumId, setAlbumId] = useState('');
  const [token, setToken] = useState('');
  const [view, setView] = useState<RetrospectiveView | null>(null);
  const [message, setMessage] = useState<{
    tone: 'info' | 'success' | 'danger';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = Boolean(albumId.trim() && token.trim());

  async function load() {
    if (!ready) return;
    setBusy(true);
    setMessage({ tone: 'info', text: 'Lendo fotos, cartas e músicas…' });

    try {
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/retrospective`,
        { headers: { authorization: `Bearer ${token.trim()}` } },
      );

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const data = (await response.json()) as { retrospective: RetrospectiveView };
      setView(data.retrospective);
      setMessage({
        tone: 'success',
        text: `${data.retrospective.entries.length} momentos em ${data.retrospective.range.label}.`,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório · Etapa 8</p>
        <h1 className={styles.title}>
          Nossa <em>retrospectiva</em>
        </h1>
        <p className={styles.lede}>
          A retrospectiva nasce do que já existe: fotos são agrupadas pelo mês de envio, cartas e
          músicas entram pela data de criação. Nada é inventado. O resumo e a linha do tempo podem
          ser incluídos na composição do livro.
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="retrospective-credentials">
        <h2 id="retrospective-credentials" className={styles.panelTitle}>
          Álbum
        </h2>
        <div className={styles.fields}>
          <Field id="retro-album" label="albumId" hint="O id devolvido na criação do álbum.">
            <Input
              id="retro-album"
              value={albumId}
              onChange={(event) => setAlbumId(event.target.value)}
              placeholder="clx…"
              autoComplete="off"
            />
          </Field>
          <Field id="retro-token" label="editToken" hint="Bearer exibido uma única vez.">
            <Input
              id="retro-token"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="edt_…"
              autoComplete="off"
            />
          </Field>
        </div>
        <div className={styles.actions}>
          <Button type="button" onClick={load} disabled={!ready || busy} loading={busy}>
            Gerar retrospectiva
          </Button>
          <a className={styles.link} href="/lab/book">
            Abrir o laboratório do livro
          </a>
        </div>
        {message ? (
          <Alert tone={message.tone} className={styles.message}>
            {message.text}
          </Alert>
        ) : null}
      </section>

      {view ? (
        <>
          <section className={styles.summary} aria-labelledby="retrospective-summary">
            <div>
              <p className={styles.range}>{view.range.label}</p>
              <h2 id="retrospective-summary" className={styles.summaryTitle}>
                {view.title ?? 'Sem título'}
              </h2>
              <p className={styles.summaryText}>{view.summary}</p>
            </div>
            <dl className={styles.stats}>
              <div>
                <dt>fotos</dt>
                <dd>{view.stats.photos}</dd>
              </div>
              <div>
                <dt>cartas</dt>
                <dd>{view.stats.letters}</dd>
              </div>
              <div>
                <dt>músicas</dt>
                <dd>{view.stats.tracks}</dd>
              </div>
              <div>
                <dt>pessoas</dt>
                <dd>{view.stats.people}</dd>
              </div>
              <div>
                <dt>palavras</dt>
                <dd>{view.stats.words.toLocaleString('pt-BR')}</dd>
              </div>
              <div>
                <dt>meses</dt>
                <dd>{view.stats.months}</dd>
              </div>
            </dl>
          </section>

          {view.warnings.length > 0 ? (
            <div className={styles.warnings}>
              {view.warnings.map((warning) => (
                <Badge key={warning} tone="warning">
                  {WARNING_LABEL[warning] ?? warning}
                </Badge>
              ))}
            </div>
          ) : null}

          <section className={styles.timeline} aria-labelledby="retrospective-timeline">
            <h2 id="retrospective-timeline" className={styles.sectionTitle}>
              Linha do tempo
            </h2>
            <ol className={styles.entries}>
              {view.entries.map((entry) => (
                <li key={entry.id} className={styles.entry}>
                  <div className={styles.dateColumn}>
                    <span className={styles.date}>{entry.periodLabel}</span>
                    <Badge tone={entry.kind === 'photo' ? 'accent' : 'neutral'}>
                      {KIND_LABEL[entry.kind] ?? entry.kind}
                    </Badge>
                  </div>
                  <div className={styles.entryBody}>
                    <div className={styles.entryHead}>
                      <strong>{entry.title}</strong>
                      <span>{entry.dateLabel}</span>
                    </div>
                    {entry.description ? (
                      <p className={styles.entryText}>{entry.description}</p>
                    ) : null}
                    {entry.photoId ? (
                      <div className={styles.thumb}>
                        {entry.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={entry.photoUrl} alt={entry.photoAlt ?? 'Foto da memória'} />
                        ) : (
                          <span>foto indisponível</span>
                        )}
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={styles.highlights} aria-labelledby="retrospective-highlights">
            <h2 id="retrospective-highlights" className={styles.sectionTitle}>
              Destaques
            </h2>
            <ul>
              <li>
                <strong>Primeira foto:</strong>{' '}
                {view.highlights.firstPhoto?.alt ?? 'nenhuma foto ainda'}
              </li>
              <li>
                <strong>Última foto:</strong>{' '}
                {view.highlights.lastPhoto?.alt ?? 'nenhuma foto ainda'}
              </li>
              <li>
                <strong>Carta mais longa:</strong>{' '}
                {view.highlights.longestLetter
                  ? `${view.highlights.longestLetter.title ?? 'sem título'} (${view.highlights.longestLetter.words} palavras)`
                  : 'nenhuma carta ainda'}
              </li>
            </ul>
          </section>
        </>
      ) : (
        <p className={styles.empty}>
          Informe um álbum e um editToken para ver a retrospectiva. Fotos em processamento e mídia
          sem variante ficam de fora.
        </p>
      )}

      <footer className={styles.footer}>
        <p>
          Serviço em <code>src/server/services/retrospective-service.ts</code>. A linha do tempo é
          determinística; a mesma base produz o mesmo resultado. Para incluir no livro, use
          &quot;Retrospectiva&quot; no laboratório do livro ou envie{' '}
          <code>retrospective: true</code> em <code>/book/compose</code>.
        </p>
      </footer>
    </ThemeScope>
  );
}
