'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Field, Input, ThemeScope } from '@/components/ui';
import type { ExportManifest } from '@/server/services/export-service';
import styles from './export.module.css';

type Tone = 'info' | 'success' | 'danger';

interface Message {
  tone: Tone;
  text: string;
}

interface ApiErrorPayload {
  message?: string;
  error?: string;
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as ApiErrorPayload;
    return payload.message ?? payload.error ?? `Erro ${response.status}.`;
  } catch {
    return `Erro ${response.status}.`;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ExportLab() {
  const [albumId, setAlbumId] = useState('');
  const [token, setToken] = useState('');
  const [manifest, setManifest] = useState<ExportManifest | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState<'manifest' | 'archive' | null>(null);
  const [publicToken, setPublicToken] = useState('');

  const ready = Boolean(albumId.trim() && token.trim());

  function headers(): HeadersInit {
    return { authorization: `Bearer ${token.trim()}` };
  }

  async function loadManifest() {
    if (!ready) return;
    setBusy('manifest');
    setMessage({ tone: 'info', text: 'Montando o manifesto de exportação…' });

    try {
      const response = await fetch(`/api/v1/albums/${encodeURIComponent(albumId.trim())}/export`, {
        headers: headers(),
        cache: 'no-store',
      });

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const data = (await response.json()) as { manifest: ExportManifest };
      setManifest(data.manifest);
      setMessage({
        tone: 'success',
        text: `Manifesto pronto: ${data.manifest.spreads.length} spreads e ${data.manifest.files.length} arquivos previstos.`,
      });
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede ao ler o manifesto.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function downloadArchive() {
    if (!ready) return;
    setBusy('archive');
    setMessage({ tone: 'info', text: 'Gerando o ZIP com fotos e clipes…' });

    try {
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/export/archive`,
        { headers: headers(), cache: 'no-store' },
      );

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const blob = await response.blob();
      const disposition = response.headers.get('content-disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] ?? 'nosso-livro.zip';
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);

      setMessage({
        tone: 'success',
        text: `ZIP gerado (${formatBytes(blob.size)}). Confira a pasta de downloads.`,
      });
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede ao gerar o ZIP.',
      });
    } finally {
      setBusy(null);
    }
  }

  const printLink = ready
    ? `/imprimir#editar=${encodeURIComponent(`${albumId.trim()}.${token.trim()}`)}`
    : '/imprimir';

  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório — Etapa 12</p>
        <h1 className={styles.title}>
          O livro <em>fora do app</em>
        </h1>
        <p className={styles.lede}>
          Inspecione o manifesto, baixe o ZIP com textos, fotos processadas e clipes, e abra a
          versão de impressão. O PDF sai pelo diálogo do navegador, com os mesmos spreads da
          leitura.
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="export-credentials">
        <h2 id="export-credentials" className={styles.panelTitle}>
          Álbum
        </h2>
        <div className={styles.fields}>
          <Field id="export-lab-album" label="albumId" hint="O id devolvido na criação.">
            <Input
              id="export-lab-album"
              value={albumId}
              onChange={(event) => setAlbumId(event.target.value)}
              placeholder="clx…"
              autoComplete="off"
            />
          </Field>
          <Field id="export-lab-token" label="editToken" hint="Bearer exibido uma única vez.">
            <Input
              id="export-lab-token"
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
            onClick={loadManifest}
            disabled={!ready || busy !== null}
            loading={busy === 'manifest'}
          >
            Ler manifesto
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={downloadArchive}
            disabled={!ready || busy !== null}
            loading={busy === 'archive'}
          >
            Baixar ZIP
          </Button>
          <a className={styles.link} href={printLink}>
            Abrir impressão
          </a>
          <a className={styles.link} href="/criar">
            Voltar para a criação
          </a>
        </div>
        {message ? (
          <Alert tone={message.tone} className={styles.message}>
            {message.text}
          </Alert>
        ) : null}
      </section>

      <section className={styles.panel} aria-labelledby="export-public">
        <h2 id="export-public" className={styles.panelTitle}>
          Impressão pública
        </h2>
        <p className={styles.hint}>
          Cole um publicToken para abrir a versão de impressão da página pública, sem editToken.
        </p>
        <div className={styles.inline}>
          <Input
            value={publicToken}
            onChange={(event) => setPublicToken(event.target.value)}
            placeholder="pub_…"
            autoComplete="off"
          />
          <a
            className={styles.link}
            href={
              publicToken.trim() ? `/a/${encodeURIComponent(publicToken.trim())}/imprimir` : '#'
            }
          >
            Abrir impressão pública
          </a>
        </div>
      </section>

      {manifest ? (
        <>
          <section className={styles.summary} aria-labelledby="export-summary">
            <div>
              <p className={styles.range}>
                {manifest.album.status.toLowerCase()} · tema {manifest.album.themeKey}
              </p>
              <h2 id="export-summary" className={styles.summaryTitle}>
                {manifest.album.title ?? 'Sem título'}
              </h2>
              <p className={styles.summaryText}>
                Livro {manifest.book.mode} · {manifest.spreads.length} spreads ·{' '}
                {manifest.files.length} arquivos · gerado em{' '}
                {new Date(manifest.generatedAt).toLocaleString('pt-BR')}.
              </p>
              <div className={styles.badges}>
                <Badge tone={manifest.book.mode === 'stored' ? 'success' : 'warning'}>
                  livro {manifest.book.mode}
                </Badge>
                <Badge tone={manifest.aiAssisted.letters > 0 ? 'warning' : 'neutral'}>
                  {manifest.aiAssisted.letters} textos com IA
                </Badge>
                <Badge tone={manifest.warnings.length > 0 ? 'warning' : 'success'}>
                  {manifest.warnings.length} avisos
                </Badge>
              </div>
            </div>
            <dl className={styles.stats}>
              <div>
                <dt>spreads</dt>
                <dd>{manifest.book.stats.spreads}</dd>
              </div>
              <div>
                <dt>fotos</dt>
                <dd>{manifest.book.stats.photos}</dd>
              </div>
              <div>
                <dt>textos</dt>
                <dd>{manifest.book.stats.letters}</dd>
              </div>
              <div>
                <dt>faixas</dt>
                <dd>{manifest.book.stats.tracks}</dd>
              </div>
            </dl>
          </section>

          <section className={styles.panel} aria-labelledby="export-files">
            <h2 id="export-files" className={styles.panelTitle}>
              Arquivos
            </h2>
            <ul className={styles.files}>
              {manifest.files.map((file) => (
                <li key={file.path}>
                  <code>{file.path}</code>
                  <span>
                    {file.kind} · {formatBytes(file.bytes)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {manifest.warnings.length > 0 ? (
            <section className={styles.panel} aria-labelledby="export-warnings">
              <h2 id="export-warnings" className={styles.panelTitle}>
                Avisos
              </h2>
              <ul className={styles.warnings}>
                {manifest.warnings.map((warning, index) => (
                  <li key={`${warning.code}-${index}`}>
                    <strong>{warning.code}</strong> — {warning.message}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <details className={styles.raw}>
            <summary>JSON bruto do manifesto</summary>
            <pre>{JSON.stringify(manifest, null, 2)}</pre>
          </details>
        </>
      ) : null}

      <footer className={styles.footer}>
        <p>
          O ZIP inclui apenas variantes processadas (sem EXIF/GPS) e clipes de até 30 s. O PDF não é
          gerado no servidor: a impressão usa o renderizador dos 34 layouts no navegador.
        </p>
      </footer>
    </ThemeScope>
  );
}
