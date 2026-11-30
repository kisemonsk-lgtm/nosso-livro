'use client';

import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Alert, Badge, Button, Spinner, buttonClassName } from '@/components/ui';
import type { AssetView } from '@/server/services/media-service';
import { albumPath, api } from '../api';
import type { StepProps } from '../step-props';
import styles from '../wizard.module.css';

type UploadStatus = 'waiting' | 'presign' | 'uploading' | 'processing' | 'done' | 'error';

interface UploadItem {
  key: string;
  name: string;
  status: UploadStatus;
  message?: string;
}

const UPLOAD_LABEL: Record<UploadStatus, string> = {
  waiting: 'na fila',
  presign: 'preparando',
  uploading: 'enviando',
  processing: 'processando',
  done: 'enviado',
  error: 'falhou',
};

const ASSET_LABEL: Record<AssetView['status'], string> = {
  PENDING: 'na fila',
  PROCESSING: 'processando',
  READY: 'pronta',
  FAILED: 'falhou',
};

function thumbUrl(asset: AssetView): string | null {
  const preferred =
    asset.variants.find((variant) => variant.label === 'thumb') ??
    asset.variants.find((variant) => variant.label === 'card') ??
    asset.variants[0];
  return preferred?.url ?? null;
}

export function PhotosStep({ credentials, wizard, refresh, notify }: StepProps) {
  const [assets, setAssets] = useState<AssetView[]>([]);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const step = wizard.state.steps.find((entry) => entry.id === 'photos');
  const blocker = step?.blockers[0];

  const loadAssets = useCallback(async () => {
    try {
      const data = await api<{ assets: AssetView[] }>(
        credentials,
        albumPath(credentials, '/assets'),
      );
      setAssets(data.assets.filter((asset) => asset.kind === 'IMAGE'));
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível listar as fotos.',
      });
    } finally {
      setLoading(false);
    }
  }, [credentials, notify]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  useEffect(() => {
    if (!assets.some((asset) => asset.status === 'PENDING' || asset.status === 'PROCESSING')) {
      return;
    }

    const timer = setInterval(() => {
      void loadAssets();
    }, 2500);

    return () => clearInterval(timer);
  }, [assets, loadAssets]);

  function updateUpload(key: string, status: UploadStatus, message?: string) {
    setUploads((current) =>
      current.map((item) => (item.key === key ? { ...item, status, message } : item)),
    );
  }

  async function uploadFiles(files: File[]) {
    const images = files.filter((file) => file.type.startsWith('image/'));
    if (images.length === 0) {
      notify({ tone: 'danger', text: 'Escolha arquivos de imagem.' });
      return;
    }

    setUploading(true);
    for (const file of images) {
      const key = `${file.name}:${file.size}:${file.lastModified}:${Math.random()}`;
      setUploads((current) => [...current, { key, name: file.name, status: 'waiting' }]);

      try {
        updateUpload(key, 'presign');
        const presign = await api<{
          asset: { id: string };
          upload: { url: string; method: string; headers: Record<string, string> };
        }>(credentials, '/api/v1/assets/presign', {
          method: 'POST',
          body: JSON.stringify({
            albumId: credentials.albumId,
            kind: 'IMAGE',
            mime: file.type || 'image/jpeg',
            bytes: file.size,
            filename: file.name,
          }),
        });

        updateUpload(key, 'uploading');
        const put = await fetch(presign.upload.url, {
          method: presign.upload.method || 'PUT',
          headers: presign.upload.headers,
          body: file,
        });

        if (!put.ok) {
          throw new Error(`O storage recusou o envio (${put.status}).`);
        }

        updateUpload(key, 'processing');
        await api(credentials, `/api/v1/assets/${encodeURIComponent(presign.asset.id)}/commit`, {
          method: 'POST',
          body: '{}',
        });
        updateUpload(key, 'done');
      } catch (error) {
        updateUpload(
          key,
          'error',
          error instanceof Error ? error.message : 'Não foi possível enviar a foto.',
        );
      }
    }

    setUploading(false);
    await loadAssets();
    await refresh();
    notify({
      tone: 'success',
      text: 'Envio concluído. O processamento continua em segundo plano; acompanhe os estados.',
    });
  }

  function onInputChange(files: FileList | null) {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    if (inputRef.current) inputRef.current.value = '';
    void uploadFiles(list);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (event.dataTransfer.files.length > 0) {
      void uploadFiles(Array.from(event.dataTransfer.files));
    }
  }

  async function retry(assetId: string) {
    setRetryingId(assetId);
    try {
      await api(credentials, `/api/v1/assets/${encodeURIComponent(assetId)}/retry`, {
        method: 'POST',
      });
      await loadAssets();
      notify({ tone: 'success', text: 'Foto reenviada para a fila de processamento.' });
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível repetir o processamento.',
      });
    } finally {
      setRetryingId(null);
    }
  }

  const ready = assets.filter((asset) => asset.status === 'READY').length;
  const processing = assets.filter(
    (asset) => asset.status === 'PENDING' || asset.status === 'PROCESSING',
  ).length;
  const failed = assets.filter((asset) => asset.status === 'FAILED').length;

  return (
    <div>
      {blocker ? (
        <Alert tone="warning" title="Falta uma foto pronta">
          {blocker.message}
        </Alert>
      ) : null}

      <section className={styles.panel} aria-labelledby="photos-upload">
        <div className={styles.panelHead}>
          <div>
            <h3 id="photos-upload" className={styles.panelTitle}>
              Enviar fotos
            </h3>
            <p className={styles.panelHint}>
              As imagens são convertidas para WebP e o EXIF é removido por privacidade. A primeira
              foto pronta abre o livro.
            </p>
          </div>
          <Badge tone={ready > 0 ? 'success' : 'warning'}>
            {ready} pronta{ready === 1 ? '' : 's'}
          </Badge>
        </div>

        <div
          className={styles.uploadZone}
          onDragOver={(event) => event.preventDefault()}
          onDrop={onDrop}
        >
          <p className={styles.small}>Arraste fotos para cá ou escolha arquivos do computador.</p>
          <label className={buttonClassName({ variant: 'secondary' })} htmlFor="wizard-photo-input">
            Escolher fotos
          </label>
          <input
            ref={inputRef}
            id="wizard-photo-input"
            className={styles.uploadInput}
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => onInputChange(event.target.files)}
          />
          <p className={`${styles.small} ${styles.muted}`}>
            JPEG, PNG, WebP ou AVIF. O limite e os formatos são validados pelo pipeline.
          </p>
        </div>

        {uploads.length > 0 ? (
          <ul className={styles.uploadList} aria-live="polite">
            {uploads.map((item) => (
              <li key={item.key} className={styles.uploadItem}>
                <span>{item.name}</span>
                <span className={styles.uploadStatus}>
                  {UPLOAD_LABEL[item.status]}
                  {item.message ? ` · ${item.message}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        <div className={styles.actions}>
          {uploading ? <Spinner label="Enviando fotos…" /> : null}
          <span className={`${styles.small} ${styles.muted}`}>
            {assets.length} foto{assets.length === 1 ? '' : 's'} · {ready} pronta
            {ready === 1 ? '' : 's'} · {processing} processando · {failed} com falha
          </span>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="photos-grid">
        <div className={styles.panelHead}>
          <div>
            <h3 id="photos-grid" className={styles.panelTitle}>
              Fotos do álbum
            </h3>
            <p className={styles.panelHint}>
              Fotos com falha podem ser reprocessadas. A ordem do livro é definida na composição.
            </p>
          </div>
        </div>

        {loading ? (
          <Spinner label="Carregando fotos…" />
        ) : assets.length === 0 ? (
          <p className={styles.empty}>Nenhuma foto ainda. Envie a primeira para começar o livro.</p>
        ) : (
          <ul className={styles.photoGrid}>
            {assets.map((asset, index) => {
              const url = thumbUrl(asset);
              return (
                <li key={asset.id} className={styles.photoCard}>
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      className={styles.photoImage}
                      src={url}
                      alt={`Foto ${index + 1} do álbum`}
                      loading="lazy"
                    />
                  ) : (
                    <div className={styles.photoPlaceholder}>sem prévia</div>
                  )}
                  <div className={styles.photoMeta}>
                    <span className={styles.photoStatus}>{ASSET_LABEL[asset.status]}</span>
                    {asset.status === 'FAILED' ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => retry(asset.id)}
                        loading={retryingId === asset.id}
                        disabled={retryingId !== null}
                      >
                        Tentar de novo
                      </Button>
                    ) : null}
                  </div>
                  {asset.error ? <p className={styles.photoError}>{asset.error}</p> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
