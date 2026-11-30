'use client';

import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Field, Input, Spinner, ThemeScope } from '@/components/ui';
import type { PublicationStatus, PublicationView } from '@/server/services/publication-service';
import styles from './publication.module.css';

type Tone = 'info' | 'success' | 'danger';

interface Message {
  tone: Tone;
  text: string;
}

interface PublishResponse {
  publicToken: string | null;
  publicUrl: string | null;
  alreadyPublished: boolean;
  rotated?: boolean;
}

interface ApiErrorPayload {
  error?: string;
  message?: string;
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as ApiErrorPayload;
    return payload.message ?? payload.error ?? `Erro ${response.status}.`;
  } catch {
    return `Erro ${response.status}.`;
  }
}

function formatDate(value: string | null): string {
  if (!value) return 'sem prazo';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function statusLabel(status: PublicationStatus | null): string {
  if (!status) return 'desconhecido';
  if (status.hasActiveLink) return 'link ativo';
  if (status.status === 'UNPUBLISHED') return 'despublicado';
  return 'rascunho';
}

export function PublicationLab() {
  const [albumId, setAlbumId] = useState('');
  const [token, setToken] = useState('');
  const [status, setStatus] = useState<PublicationStatus | null>(null);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [publicToken, setPublicToken] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState<'load' | 'publish' | 'rotate' | 'unpublish' | null>(null);
  const [inspectToken, setInspectToken] = useState('');
  const [publication, setPublication] = useState<PublicationView | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [copied, setCopied] = useState(false);

  const ready = Boolean(albumId.trim() && token.trim());

  function headers(): HeadersInit {
    return { authorization: `Bearer ${token.trim()}` };
  }

  useEffect(() => {
    if (!publicUrl) {
      setQr(null);
      return;
    }

    let cancelled = false;
    void import('qrcode')
      .then(async (module) => {
        const dataUrl = await module.default.toDataURL(publicUrl, {
          width: 240,
          margin: 1,
          errorCorrectionLevel: 'M',
        });
        if (!cancelled) setQr(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });

    return () => {
      cancelled = true;
    };
  }, [publicUrl]);

  async function load() {
    if (!ready) return;
    setBusy('load');
    setMessage({ tone: 'info', text: 'Lendo o status da publicação…' });

    try {
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/publication`,
        { headers: headers(), cache: 'no-store' },
      );

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const data = (await response.json()) as { publication: PublicationStatus };
      setStatus(data.publication);
      setMessage({
        tone: 'success',
        text: `Status lido: ${statusLabel(data.publication)}.`,
      });
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede ao ler o status.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function publish(rotate: boolean) {
    if (!ready) return;
    setBusy(rotate ? 'rotate' : 'publish');
    setMessage({ tone: 'info', text: rotate ? 'Gerando novo link…' : 'Publicando…' });

    try {
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/${rotate ? 'publish/rotate' : 'publish'}`,
        { method: 'POST', headers: headers(), cache: 'no-store' },
      );

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const data = (await response.json()) as PublishResponse;
      setPublicUrl(data.publicUrl);
      setPublicToken(data.publicToken);
      setCopied(false);

      if (data.publicUrl) {
        setMessage({
          tone: 'success',
          text: rotate
            ? 'Novo link gerado; o anterior foi invalidado.'
            : 'Livro publicado. O token aparece uma única vez.',
        });
      } else {
        setMessage({
          tone: 'info',
          text: 'O livro já estava publicado. O link ativo não pode ser exibido de novo; use “Gerar novo link”.',
        });
      }

      await load();
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede ao publicar.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function unpublish() {
    if (!ready) return;
    if (!window.confirm('Despublicar invalida o link atual imediatamente. Continuar?')) return;

    setBusy('unpublish');
    setMessage({ tone: 'info', text: 'Despublicando…' });

    try {
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/unpublish`,
        { method: 'POST', headers: headers(), cache: 'no-store' },
      );

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      setPublicUrl(null);
      setPublicToken(null);
      setQr(null);
      setMessage({ tone: 'success', text: 'Livro despublicado. O link não funciona mais.' });
      await load();
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede ao despublicar.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function copyLink() {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setMessage({ tone: 'success', text: 'Link público copiado.' });
    } catch {
      setMessage({ tone: 'danger', text: `Não foi possível copiar. Use o link ${publicUrl}` });
    }
  }

  async function inspect() {
    const value = inspectToken.trim() || publicToken || '';
    if (!value) {
      setMessage({ tone: 'danger', text: 'Informe um publicToken para ler a publicação.' });
      return;
    }

    setInspecting(true);
    setMessage({ tone: 'info', text: 'Lendo a publicação como um leitor…' });

    try {
      const response = await fetch(`/api/v1/publications/${encodeURIComponent(value)}`, {
        cache: 'no-store',
      });

      if (!response.ok) {
        setPublication(null);
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const data = (await response.json()) as { publication: PublicationView };
      setPublication(data.publication);
      setMessage({
        tone: 'success',
        text: `Publicação lida: ${data.publication.book.stats.spreads} spreads, ${data.publication.people.length} pessoas.`,
      });
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede ao ler a publicação.',
      });
    } finally {
      setInspecting(false);
    }
  }

  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório — Etapa 11</p>
        <h1 className={styles.title}>
          O livro <em>publicado</em>
        </h1>
        <p className={styles.lede}>
          Publique, rotacione e despublicue pelo mesmo serviço que a criação usa. O token público
          aparece uma única vez; o QR Code é gerado no navegador. A leitura abaixo usa o endpoint
          público, sem editToken.
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="publication-credentials">
        <h2 id="publication-credentials" className={styles.panelTitle}>
          Álbum
        </h2>
        <div className={styles.fields}>
          <Field id="publication-lab-album" label="albumId" hint="O id devolvido na criação.">
            <Input
              id="publication-lab-album"
              value={albumId}
              onChange={(event) => setAlbumId(event.target.value)}
              placeholder="clx…"
              autoComplete="off"
            />
          </Field>
          <Field id="publication-lab-token" label="editToken" hint="Bearer exibido uma única vez.">
            <Input
              id="publication-lab-token"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="edt_…"
              autoComplete="off"
            />
          </Field>
        </div>
        <div className={styles.actions}>
          <Button
            type="button"
            onClick={load}
            disabled={!ready || busy !== null}
            loading={busy === 'load'}
          >
            Ler status
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => publish(false)}
            disabled={!ready || busy !== null}
            loading={busy === 'publish'}
          >
            Publicar
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => publish(true)}
            disabled={!ready || busy !== null}
            loading={busy === 'rotate'}
          >
            Gerar novo link
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={unpublish}
            disabled={!ready || busy !== null}
            loading={busy === 'unpublish'}
          >
            Despublicar
          </Button>
        </div>
        {message ? (
          <Alert tone={message.tone} className={styles.message}>
            {message.text}
          </Alert>
        ) : null}
      </section>

      {status ? (
        <section className={styles.summary} aria-labelledby="publication-status">
          <div>
            <p className={styles.range}>
              {status.albumId} · {statusLabel(status)}
            </p>
            <h2 id="publication-status" className={styles.summaryTitle}>
              {status.bookReady ? 'Livro pronto para leitura' : 'Livro ainda sem spreads salvos'}
            </h2>
            <p className={styles.summaryText}>
              Publicado em {formatDate(status.publishedAt)} · link{' '}
              {status.hasActiveLink ? 'ativo' : 'inativo'} · expira em{' '}
              {formatDate(status.expiresAt)}.
            </p>
            <Badge
              tone={
                status.hasActiveLink
                  ? 'success'
                  : status.status === 'UNPUBLISHED'
                    ? 'warning'
                    : 'neutral'
              }
            >
              {statusLabel(status)}
            </Badge>
          </div>

          <dl className={styles.stats}>
            <div>
              <dt>spreads</dt>
              <dd>{status.storedSpreads}</dd>
            </div>
            <div>
              <dt>pessoas</dt>
              <dd>{status.people}</dd>
            </div>
            <div>
              <dt>textos</dt>
              <dd>{status.letters}</dd>
            </div>
            <div>
              <dt>com IA</dt>
              <dd>{status.aiAssistedLetters}</dd>
            </div>
          </dl>
        </section>
      ) : null}

      {publicUrl ? (
        <section className={styles.panel} aria-labelledby="publication-link">
          <h2 id="publication-link" className={styles.panelTitle}>
            Link público
          </h2>
          <div className={styles.linkRow}>
            <Input value={publicUrl} readOnly onFocus={(event) => event.currentTarget.select()} />
            <Button type="button" variant="secondary" onClick={copyLink}>
              {copied ? 'Copiado' : 'Copiar'}
            </Button>
            <a className={styles.link} href={publicUrl} target="_blank" rel="noreferrer">
              Abrir página
            </a>
          </div>
          <div className={styles.qrRow}>
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className={styles.qr}
                src={qr}
                alt="QR Code do link público"
                width={220}
                height={220}
              />
            ) : (
              <Spinner label="Gerando QR Code…" />
            )}
            <p className={styles.qrCaption}>
              O QR Code é gerado localmente, sem enviar o link a terceiros.
            </p>
          </div>
        </section>
      ) : null}

      <section className={styles.panel} aria-labelledby="publication-inspect">
        <h2 id="publication-inspect" className={styles.panelTitle}>
          Leitura pública
        </h2>
        <p className={styles.hint}>
          Cole um publicToken (o link termina em <code>/a/&lt;token&gt;</code>) para ler a mesma
          resposta que a página pública usa.
        </p>
        <div className={styles.linkRow}>
          <Input
            value={inspectToken}
            onChange={(event) => setInspectToken(event.target.value)}
            placeholder="pub_…"
            autoComplete="off"
          />
          <Button type="button" onClick={inspect} loading={inspecting} disabled={inspecting}>
            Ler publicação
          </Button>
          {publicToken ? (
            <Button type="button" variant="secondary" onClick={() => setInspectToken(publicToken)}>
              Usar token recém-gerado
            </Button>
          ) : null}
        </div>

        {publication ? (
          <>
            <h3 className={styles.bookTitle}>{publication.album.title ?? 'Sem título'}</h3>
            <p className={styles.hint}>
              Tema {publication.album.themeKey} · {publication.book.stats.spreads} spreads ·{' '}
              {publication.book.stats.photos} fotos · {publication.book.stats.letters} textos ·{' '}
              {publication.book.stats.tracks} faixas
            </p>
            {publication.aiAssisted.notice ? (
              <Alert tone="info" className={styles.message}>
                {publication.aiAssisted.notice} ({publication.aiAssisted.letters} textos)
              </Alert>
            ) : null}
            <ul className={styles.people}>
              {publication.people.map((person, index) => (
                <li key={`${person.name}-${index}`}>
                  <strong>{person.name}</strong> · {person.role.toLowerCase()}
                  {person.relation ? ` · ${person.relation}` : ''}
                </li>
              ))}
            </ul>
            <details className={styles.raw}>
              <summary>JSON bruto da publicação</summary>
              <pre>{JSON.stringify(publication, null, 2)}</pre>
            </details>
          </>
        ) : null}
      </section>

      <footer className={styles.footer}>
        <p>
          Publicar mantém o token apenas em hash (argon2id + índice cego HMAC). O link expira em 30
          dias e pode ser rotacionado; a rotação invalida o anterior na hora. Despublicar mantém o
          conteúdo salvo para edição.
        </p>
      </footer>
    </ThemeScope>
  );
}
