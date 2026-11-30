'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Spinner } from '@/components/ui';
import type { PublicationStatus } from '@/server/services/publication-service';
import { albumPath, api } from './api';
import type { StepProps } from './step-props';
import styles from './wizard.module.css';

interface PublishResponse {
  publicToken: string | null;
  publicUrl: string | null;
  alreadyPublished: boolean;
  rotated?: boolean;
}

function formatDate(value: string | null): string {
  if (!value) return '';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function PublicationPanel({ credentials, wizard, refresh, notify }: StepProps) {
  const [status, setStatus] = useState<PublicationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'publish' | 'rotate' | 'unpublish' | null>(null);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const data = await api<{ publication: PublicationStatus }>(
        credentials,
        albumPath(credentials, '/publication'),
      );
      setStatus(data.publication);
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível ler a publicação.',
      });
    } finally {
      setLoading(false);
    }
  }, [credentials, notify]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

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

  async function publish() {
    setBusy('publish');
    try {
      const result = await api<PublishResponse>(credentials, albumPath(credentials, '/publish'), {
        method: 'POST',
      });

      if (result.publicUrl) {
        setPublicUrl(result.publicUrl);
        notify({
          tone: 'success',
          text: 'Livro publicado. Copie o link e o QR Code: eles são o acesso dos leitores.',
        });
      } else {
        notify({
          tone: 'info',
          text: 'O livro já estava publicado. O link ativo não pode ser exibido de novo; gere um novo link se precisar do QR Code.',
        });
      }

      await loadStatus();
      await refresh();
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível publicar o livro.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function rotate() {
    if (
      !window.confirm(
        'Gerar um novo link? O link atual deixa de funcionar imediatamente para todos os leitores.',
      )
    ) {
      return;
    }

    setBusy('rotate');
    try {
      const result = await api<PublishResponse>(
        credentials,
        albumPath(credentials, '/publish/rotate'),
        { method: 'POST' },
      );

      if (result.publicUrl) {
        setPublicUrl(result.publicUrl);
        setCopied(false);
        notify({ tone: 'success', text: 'Novo link gerado. O link anterior foi invalidado.' });
      }
      await loadStatus();
      await refresh();
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível gerar o novo link.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function unpublish() {
    if (
      !window.confirm(
        'Despublicar o livro? O link deixa de funcionar imediatamente. O conteúdo continua salvo para edição.',
      )
    ) {
      return;
    }

    setBusy('unpublish');
    try {
      await api(credentials, albumPath(credentials, '/unpublish'), { method: 'POST' });
      setPublicUrl(null);
      setQr(null);
      setCopied(false);
      notify({ tone: 'success', text: 'Livro despublicado. O link não funciona mais.' });
      await loadStatus();
      await refresh();
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível despublicar o livro.',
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
      notify({ tone: 'success', text: 'Link público copiado.' });
    } catch {
      notify({
        tone: 'danger',
        text: 'Não foi possível copiar. Selecione o link no campo e copie manualmente.',
      });
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="publication-title">
      <div className={styles.panelHead}>
        <div>
          <h3 id="publication-title" className={styles.panelTitle}>
            Publicação
          </h3>
          <p className={styles.panelHint}>
            Publicar cria um link público com o livro composto. O link pode ser rotacionado ou
            despublicado a qualquer momento.
          </p>
        </div>
        {status ? (
          <Badge
            tone={
              status.hasActiveLink
                ? 'success'
                : status.status === 'UNPUBLISHED'
                  ? 'warning'
                  : 'neutral'
            }
          >
            {status.hasActiveLink
              ? 'link ativo'
              : status.status === 'UNPUBLISHED'
                ? 'despublicado'
                : 'rascunho'}
          </Badge>
        ) : null}
      </div>

      {loading ? (
        <Spinner label="Lendo a publicação…" />
      ) : status ? (
        <>
          <dl className={styles.bookStats}>
            <div className={styles.stat}>
              <dt>spreads</dt>
              <dd>{status.storedSpreads}</dd>
            </div>
            <div className={styles.stat}>
              <dt>pessoas</dt>
              <dd>{status.people}</dd>
            </div>
            <div className={styles.stat}>
              <dt>textos</dt>
              <dd>{status.letters}</dd>
            </div>
            <div className={styles.stat}>
              <dt>com IA</dt>
              <dd>{status.aiAssistedLetters}</dd>
            </div>
          </dl>

          <p className={`${styles.small} ${styles.muted}`} style={{ marginTop: '0.7rem' }}>
            {status.hasActiveLink
              ? `Link ativo${status.expiresAt ? ` até ${formatDate(status.expiresAt)}` : ' sem prazo'}.`
              : 'Nenhum link público ativo.'}
            {status.publishedAt ? ` Última publicação: ${formatDate(status.publishedAt)}.` : ''}
          </p>

          {!wizard.state.canComplete ? (
            <Alert tone="warning" className={styles.message} title="Conclusão pendente">
              Resolva os bloqueios da revisão antes de publicar. O botão fica liberado quando o
              livro estiver composto e os passos obrigatórios estiverem completos.
            </Alert>
          ) : null}

          {publicUrl ? (
            <div className={styles.editLinkBox} style={{ marginTop: '0.9rem' }}>
              <label className={styles.panelTitle} htmlFor="publication-link">
                Link público
              </label>
              <input
                id="publication-link"
                className={styles.editLinkInput}
                value={publicUrl}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
              <div className={styles.copyRow}>
                <Button type="button" variant="secondary" size="sm" onClick={copyLink}>
                  {copied ? 'Copiado' : 'Copiar link'}
                </Button>
                <a className={styles.textButton} href={publicUrl} target="_blank" rel="noreferrer">
                  Abrir página pública
                </a>
                <a
                  className={styles.textButton}
                  href={`${publicUrl}/imprimir`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Imprimir / PDF
                </a>
              </div>
              <div className={styles.qrBox}>
                {qr ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className={styles.qrImage}
                    src={qr}
                    alt="QR Code para abrir o livro no celular"
                    width={240}
                    height={240}
                  />
                ) : (
                  <Spinner label="Gerando QR Code…" />
                )}
                <p className={styles.qrCaption}>Aponte a câmera do celular para abrir o livro.</p>
              </div>
            </div>
          ) : status.hasActiveLink ? (
            <Alert tone="info" className={styles.message}>
              O link ativo não pode ser exibido novamente porque o token é mostrado uma única vez.
              Gere um novo link para obter a URL e o QR Code; o anterior será invalidado.
            </Alert>
          ) : null}

          <div className={styles.actions}>
            {!status.hasActiveLink ? (
              <Button
                type="button"
                onClick={publish}
                loading={busy === 'publish'}
                disabled={busy !== null || !wizard.state.canComplete}
              >
                Publicar livro
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                onClick={rotate}
                loading={busy === 'rotate'}
                disabled={busy !== null}
              >
                Gerar novo link
              </Button>
            )}
            {status.hasActiveLink ? (
              <Button
                type="button"
                variant="danger"
                onClick={unpublish}
                loading={busy === 'unpublish'}
                disabled={busy !== null}
              >
                Despublicar
              </Button>
            ) : null}
          </div>

          <p className={`${styles.small} ${styles.muted}`} style={{ marginTop: '0.6rem' }}>
            O leitor não precisa de conta. Qualquer pessoa com o link pode ler; compartilhe com
            cuidado. A página pública não mostra o seu token de edição.{' '}
            <a
              className={styles.textButton}
              href={`/imprimir#editar=${encodeURIComponent(`${credentials.albumId}.${credentials.editToken}`)}`}
            >
              Pré-visualizar impressão
            </a>
          </p>
        </>
      ) : (
        <p className={styles.empty}>Não foi possível ler o estado da publicação.</p>
      )}
    </section>
  );
}
