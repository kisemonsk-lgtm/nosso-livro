'use client';

import { useCallback, useState } from 'react';
import styles from './lab.module.css';

type AssetStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

interface AssetView {
  id: string;
  kind: 'IMAGE' | 'AUDIO';
  status: AssetStatus;
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  blurhash: string | null;
  error: string | null;
  waveform: { peaks: number[] } | null;
  variants: Array<{ label: string; format: string; url: string }>;
}

const STATUS_LABEL: Record<AssetStatus, string> = {
  PENDING: 'na fila',
  PROCESSING: 'processando',
  READY: 'pronto',
  FAILED: 'falhou',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function LabAssetsPage() {
  const [albumId, setAlbumId] = useState('');
  const [token, setToken] = useState('');
  const [assets, setAssets] = useState<AssetView[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!albumId || !token) return;
    const response = await fetch(`/api/v1/albums/${albumId}/assets`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      setMessage(`Erro ${response.status} ao listar.`);
      return;
    }
    const data = (await response.json()) as { assets: AssetView[] };
    setAssets(data.assets);
  }, [albumId, token]);

  const upload = useCallback(
    async (file: File) => {
      if (!albumId || !token) {
        setMessage('Informe albumId e editToken antes de enviar.');
        return;
      }

      setBusy(true);
      setMessage('Pedindo URL assinada…');

      try {
        const kind = file.type.startsWith('audio/') ? 'AUDIO' : 'IMAGE';
        const presign = await fetch('/api/v1/assets/presign', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: JSON.stringify({
            albumId,
            kind,
            mime: file.type,
            bytes: file.size,
            filename: file.name,
          }),
        });

        if (!presign.ok) {
          setMessage(`Presign falhou (${presign.status}): ${await presign.text()}`);
          return;
        }

        const { asset, upload: target } = (await presign.json()) as {
          asset: { id: string };
          upload: { url: string; headers: Record<string, string> };
        };

        setMessage('Enviando para o storage…');
        const put = await fetch(target.url, {
          method: 'PUT',
          headers: target.headers,
          body: file,
        });

        if (!put.ok) {
          setMessage(`Upload falhou (${put.status}).`);
          return;
        }

        setMessage('Validando e enfileirando…');
        const commit = await fetch(`/api/v1/assets/${asset.id}/commit`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: '{}',
        });

        if (!commit.ok) {
          setMessage(`Commit falhou (${commit.status}): ${await commit.text()}`);
          return;
        }

        for (let attempt = 0; attempt < 30; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          const statusResponse = await fetch(`/api/v1/assets/${asset.id}`, {
            headers: { authorization: `Bearer ${token}` },
          });
          if (!statusResponse.ok) continue;
          const { asset: current } = (await statusResponse.json()) as { asset: AssetView };
          if (current.status === 'READY' || current.status === 'FAILED') {
            setMessage(current.status === 'READY' ? 'Pronto.' : `Falhou: ${current.error}`);
            break;
          }
          setMessage(`Processando… (${attempt + 1}s)`);
        }

        await load();
      } finally {
        setBusy(false);
      }
    },
    [albumId, token, load],
  );

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório · Etapa 2</p>
        <h1>Pipeline de mídia</h1>
        <p className={styles.lede}>
          Envie uma foto ou áudio e acompanhe o estado real do asset: fila, processamento, pronto ou
          falha.
        </p>
      </header>

      <section className={styles.panel}>
        <label>
          albumId
          <input value={albumId} onChange={(event) => setAlbumId(event.target.value)} />
        </label>
        <label>
          editToken
          <input
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="edt_…"
          />
        </label>
        <div className={styles.actions}>
          <button type="button" onClick={load} disabled={busy || !albumId || !token}>
            Listar assets
          </button>
          <label className={styles.fileButton}>
            Enviar arquivo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif,audio/*"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
              }}
            />
          </label>
        </div>
        {message ? <p className={styles.message}>{message}</p> : null}
      </section>

      <section className={styles.grid}>
        {assets.map((asset) => (
          <article key={asset.id} className={styles.card}>
            <div className={styles.cardHead}>
              <span className={`${styles.badge} ${styles[asset.status.toLowerCase()]}`}>
                {STATUS_LABEL[asset.status]}
              </span>
              <span className={styles.kind}>{asset.kind === 'IMAGE' ? 'foto' : 'áudio'}</span>
            </div>

            {asset.kind === 'IMAGE' && asset.variants[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={styles.preview} src={asset.variants[0].url} alt="" />
            ) : null}

            {asset.kind === 'AUDIO' && asset.waveform?.peaks?.length ? (
              <div className={styles.waveform} aria-hidden="true">
                {asset.waveform.peaks.slice(0, 80).map((peak, index) => (
                  <span key={index} style={{ height: `${Math.max(4, peak * 100)}%` }} />
                ))}
              </div>
            ) : null}

            <dl className={styles.meta}>
              <div>
                <dt>MIME</dt>
                <dd>{asset.mime}</dd>
              </div>
              <div>
                <dt>Tamanho</dt>
                <dd>{formatBytes(asset.bytes)}</dd>
              </div>
              <div>
                <dt>Variantes</dt>
                <dd>{asset.variants.length}</dd>
              </div>
              {asset.width ? (
                <div>
                  <dt>Dimensões</dt>
                  <dd>
                    {asset.width}×{asset.height}
                  </dd>
                </div>
              ) : null}
              {asset.durationMs ? (
                <div>
                  <dt>Duração</dt>
                  <dd>{(asset.durationMs / 1000).toFixed(1)}s</dd>
                </div>
              ) : null}
            </dl>

            {asset.error ? <p className={styles.error}>{asset.error}</p> : null}
          </article>
        ))}
      </section>

      {assets.length === 0 ? <p className={styles.empty}>Nenhum asset carregado ainda.</p> : null}
    </main>
  );
}
