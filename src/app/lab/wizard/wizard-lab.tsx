'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Field, Input, ThemeScope } from '@/components/ui';
import type { WizardView } from '@/server/services/wizard-service';
import styles from './wizard-lab.module.css';

type Tone = 'info' | 'success' | 'danger';

interface Message {
  tone: Tone;
  text: string;
}

interface ApiErrorPayload {
  error?: string;
  message?: string;
  details?: { blockers?: Array<{ code: string; message: string }> };
}

async function errorMessage(response: Response): Promise<{ text: string; blockers: string[] }> {
  try {
    const payload = (await response.json()) as ApiErrorPayload;
    const blockers = (payload.details?.blockers ?? []).map((entry) => entry.message);
    return {
      text: payload.message ?? payload.error ?? `Erro ${response.status}.`,
      blockers,
    };
  } catch {
    return { text: `Erro ${response.status}.`, blockers: [] };
  }
}

function formatDate(value: string | null): string {
  if (!value) return 'não concluído';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function WizardLab() {
  const [albumId, setAlbumId] = useState('');
  const [token, setToken] = useState('');
  const [view, setView] = useState<WizardView | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [copied, setCopied] = useState(false);

  const ready = Boolean(albumId.trim() && token.trim());

  function headers(): HeadersInit {
    return { authorization: `Bearer ${token.trim()}` };
  }

  async function load() {
    if (!ready) return;
    setBusy(true);
    setMessage({ tone: 'info', text: 'Lendo o estado do wizard…' });

    try {
      const response = await fetch(`/api/v1/albums/${encodeURIComponent(albumId.trim())}/wizard`, {
        headers: headers(),
        cache: 'no-store',
      });

      if (!response.ok) {
        const failure = await errorMessage(response);
        setMessage({ tone: 'danger', text: failure.text });
        return;
      }

      const data = (await response.json()) as { wizard: WizardView };
      setView(data.wizard);
      setMessage({
        tone: 'success',
        text: `${data.wizard.state.progress.completed} de ${data.wizard.state.progress.total} etapas obrigatórias concluídas.`,
      });
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede ao ler o wizard.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function complete() {
    if (!ready) return;
    setCompleting(true);
    setMessage({ tone: 'info', text: 'Concluindo a criação…' });

    try {
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/wizard/complete`,
        { method: 'POST', headers: headers(), cache: 'no-store' },
      );

      if (!response.ok) {
        const failure = await errorMessage(response);
        setMessage({
          tone: 'danger',
          text: failure.blockers.length
            ? `${failure.text} Pendências: ${failure.blockers.join(' ')}`
            : failure.text,
        });
        return;
      }

      const data = (await response.json()) as {
        wizard: WizardView;
        completedAt: string;
        alreadyCompleted: boolean;
      };
      setView(data.wizard);
      setMessage({
        tone: 'success',
        text: data.alreadyCompleted
          ? `A criação já estava concluída em ${formatDate(data.completedAt)}. Nada foi alterado.`
          : `Criação concluída em ${formatDate(data.completedAt)}. O álbum continua em rascunho.`,
      });
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede ao concluir.',
      });
    } finally {
      setCompleting(false);
    }
  }

  async function copyEditLink() {
    if (!view) return;
    const path = `/criar#editar=${encodeURIComponent(`${view.album.id}.${token.trim()}`)}`;
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
      setCopied(true);
      setMessage({ tone: 'success', text: 'Link de edição copiado.' });
    } catch {
      setMessage({
        tone: 'danger',
        text: `Não foi possível copiar. Use o caminho ${path}`,
      });
    }
  }

  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório — Etapa 10</p>
        <h1 className={styles.title}>
          O <em>wizard</em> por dentro
        </h1>
        <p className={styles.lede}>
          Inspecione o estado derivado do acervo: progresso, bloqueios, avisos, contagens e o
          marcador de conclusão. O wizard não cria tabela nova; ele lê pessoas, fotos, cartas,
          faixas e spreads.
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="wizard-credentials">
        <h2 id="wizard-credentials" className={styles.panelTitle}>
          Álbum
        </h2>
        <div className={styles.fields}>
          <Field id="wizard-lab-album" label="albumId" hint="O id devolvido na criação do álbum.">
            <Input
              id="wizard-lab-album"
              value={albumId}
              onChange={(event) => setAlbumId(event.target.value)}
              placeholder="clx…"
              autoComplete="off"
            />
          </Field>
          <Field id="wizard-lab-token" label="editToken" hint="Bearer exibido uma única vez.">
            <Input
              id="wizard-lab-token"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="edt_…"
              autoComplete="off"
            />
          </Field>
        </div>
        <div className={styles.actions}>
          <Button type="button" onClick={load} disabled={!ready || busy} loading={busy}>
            Ler wizard
          </Button>
          <a className={styles.link} href="/criar">
            Abrir a criação guiada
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
          <section className={styles.summary} aria-labelledby="wizard-summary">
            <div>
              <p className={styles.range}>
                {view.album.status === 'PUBLISHED' ? 'publicado' : 'rascunho'} · tema{' '}
                {view.album.themeKey}
              </p>
              <h2 id="wizard-summary" className={styles.summaryTitle}>
                {view.album.title ?? 'Sem título'}
              </h2>
              <p className={styles.summaryText}>
                Próximo passo: <strong>{view.state.currentStep}</strong>. Conclusão:{' '}
                {formatDate(view.completedAt)}.
              </p>
              <div
                className={styles.progressTrack}
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={view.state.progress.percent}
                aria-label="Progresso do wizard"
              >
                <div
                  className={styles.progressBar}
                  style={{ width: `${view.state.progress.percent}%` }}
                />
              </div>
              <p className={styles.progressMeta}>
                {view.state.progress.completed} de {view.state.progress.total} etapas obrigatórias ·{' '}
                {view.state.progress.percent}% ·{' '}
                {view.state.canComplete ? 'pode concluir' : 'há pendências'}
              </p>
            </div>

            <dl className={styles.stats}>
              <div>
                <dt>pessoas</dt>
                <dd>{view.counts.people}</dd>
              </div>
              <div>
                <dt>fotos prontas</dt>
                <dd>
                  {view.counts.photos.ready}/{view.counts.photos.total}
                </dd>
              </div>
              <div>
                <dt>memórias</dt>
                <dd>{view.counts.letters}</dd>
              </div>
              <div>
                <dt>com IA</dt>
                <dd>{view.counts.aiAssistedLetters}</dd>
              </div>
              <div>
                <dt>faixas</dt>
                <dd>{view.counts.tracks}</dd>
              </div>
              <div>
                <dt>spreads</dt>
                <dd>{view.counts.spreads}</dd>
              </div>
            </dl>
          </section>

          <div className={styles.actions}>
            <Button
              type="button"
              onClick={complete}
              loading={completing}
              disabled={!view.state.canComplete || completing}
            >
              {view.completedAt ? 'Concluir novamente' : 'Concluir criação'}
            </Button>
            <Button type="button" variant="secondary" onClick={copyEditLink}>
              {copied ? 'Link copiado' : 'Copiar link de edição'}
            </Button>
            <Badge tone={view.book.mode === 'stored' ? 'success' : 'warning'}>
              livro:{' '}
              {view.book.mode === 'stored' ? `${view.book.spreads} spreads salvos` : 'não composto'}
            </Badge>
          </div>

          <section className={styles.steps} aria-labelledby="wizard-steps">
            <h2 id="wizard-steps" className={styles.sectionTitle}>
              Passos
            </h2>
            <ul className={styles.stepList}>
              {view.state.steps.map((step) => (
                <li key={step.id} className={styles.stepCard}>
                  <div className={styles.stepHead}>
                    <span className={styles.stepIndex} aria-hidden="true">
                      {step.complete ? '✓' : step.index + 1}
                    </span>
                    <div className={styles.stepMain}>
                      <p className={styles.stepTitle}>
                        {step.meta.title}
                        {step.meta.optional ? (
                          <span className={styles.optional}> · opcional</span>
                        ) : null}
                      </p>
                      <p className={styles.stepDescription}>{step.meta.description}</p>
                    </div>
                    <Badge
                      tone={
                        step.complete ? 'success' : step.blockers.length ? 'warning' : 'neutral'
                      }
                    >
                      {step.complete ? 'completo' : step.blockers.length ? 'bloqueado' : 'aviso'}
                    </Badge>
                  </div>

                  {step.blockers.length > 0 || step.warnings.length > 0 ? (
                    <ul className={styles.issues}>
                      {step.blockers.map((entry) => (
                        <li key={`b:${entry.code}`} className={styles.blocker}>
                          <strong>{entry.code}</strong> — {entry.message}
                        </li>
                      ))}
                      {step.warnings.map((entry) => (
                        <li key={`w:${entry.code}`} className={styles.warning}>
                          <strong>{entry.code}</strong> — {entry.message}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>

          {view.state.blockers.length > 0 ? (
            <section className={styles.panel} aria-labelledby="wizard-blockers">
              <h2 id="wizard-blockers" className={styles.panelTitle}>
                Bloqueios para concluir
              </h2>
              <ul className={styles.issues}>
                {view.state.blockers.map((entry) => (
                  <li key={`${entry.step}:${entry.code}`} className={styles.blocker}>
                    <strong>{entry.step}</strong> — {entry.message}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {view.state.warnings.length > 0 ? (
            <section className={styles.panel} aria-labelledby="wizard-warnings">
              <h2 id="wizard-warnings" className={styles.panelTitle}>
                Avisos (não bloqueiam)
              </h2>
              <ul className={styles.issues}>
                {view.state.warnings.map((entry) => (
                  <li key={`${entry.step}:${entry.code}`} className={styles.warning}>
                    <strong>{entry.step}</strong> — {entry.message}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <details className={styles.raw}>
            <summary>JSON bruto da resposta</summary>
            <pre>{JSON.stringify(view, null, 2)}</pre>
          </details>
        </>
      ) : null}

      <footer className={styles.footer}>
        <p>
          A conclusão grava <code>album.settings.wizard</code> com data e versão e registra
          auditoria
          <code> wizard.complete</code>. Ela não publica o álbum; a publicação é feita no passo de
          revisão ou em <a href="/lab/publication">/lab/publication</a>.
        </p>
      </footer>
    </ThemeScope>
  );
}
