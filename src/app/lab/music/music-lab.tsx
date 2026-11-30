'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Field, Input, ThemeScope } from '@/components/ui';
import styles from './music.module.css';

interface CatalogTrack {
  id: string;
  title: string;
  artist: string;
  license: string;
  licenseUrl: string | null;
  durationMs: number;
  clipMs: number;
}

interface AlbumTrack {
  id: string;
  order: number;
  source: 'catalog' | 'upload';
  title: string;
  artist: string | null;
  license: string;
  licenseUrl: string | null;
  durationMs: number | null;
  startMs: number;
  endMs: number;
  clipMs: number;
  gainDb: number;
  fadeInMs: number;
  fadeOutMs: number;
  url: string | null;
  available: boolean;
}

type Tone = 'info' | 'success' | 'danger';

function formatMs(ms: number | null): string {
  if (!ms) return '—';
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: string; error?: string };
    return payload.message ?? payload.error ?? `Erro ${response.status}.`;
  } catch {
    return `Erro ${response.status}.`;
  }
}

function TrackRow({
  track,
  index,
  total,
  busy,
  onUpdate,
  onRemove,
  onMove,
}: {
  track: AlbumTrack;
  index: number;
  total: number;
  busy: boolean;
  onUpdate: (id: string, patch: { startMs: number; endMs: number }) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onMove: (id: string, direction: -1 | 1) => Promise<void>;
}) {
  const [start, setStart] = useState(String(Math.round(track.startMs / 1000)));
  const [end, setEnd] = useState(String(Math.round(track.endMs / 1000)));

  return (
    <article className={styles.track}>
      <div className={styles.trackHead}>
        <span className={styles.order}>{String(index + 1).padStart(2, '0')}</span>
        <div className={styles.trackTitle}>
          <strong>{track.title}</strong>
          <span>{track.artist ?? 'Sem artista'}</span>
        </div>
        <Badge tone={track.source === 'catalog' ? 'accent' : 'success'}>
          {track.source === 'catalog' ? 'catálogo' : 'enviado'}
        </Badge>
      </div>

      <p className={styles.license}>
        {track.license}
        {track.licenseUrl ? (
          <>
            {' · '}
            <a href={track.licenseUrl} target="_blank" rel="noreferrer">
              licença
            </a>
          </>
        ) : null}
        {' · '}
        {track.clipMs / 1000}s de {formatMs(track.durationMs)}
      </p>

      {track.url ? (
        <audio className={styles.player} controls preload="none" src={track.url}>
          Seu navegador não reproduz áudio. Baixe o clipe em{' '}
          <a href={track.url}>arquivo de áudio</a>.
        </audio>
      ) : (
        <p className={styles.unavailable}>Clipe indisponível.</p>
      )}

      <div className={styles.clipRow}>
        <label>
          início (s)
          <input
            type="number"
            min={0}
            step={1}
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        </label>
        <label>
          fim (s)
          <input
            type="number"
            min={1}
            step={1}
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() =>
            onUpdate(track.id, {
              startMs: Math.max(0, Math.round(Number(start) * 1000)),
              endMs: Math.max(1, Math.round(Number(end) * 1000)),
            })
          }
        >
          Aplicar trecho
        </Button>
      </div>

      <div className={styles.trackActions}>
        <Button
          type="button"
          variant="ghost"
          disabled={busy || index === 0}
          onClick={() => onMove(track.id, -1)}
        >
          ↑ subir
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy || index === total - 1}
          onClick={() => onMove(track.id, 1)}
        >
          ↓ descer
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => onRemove(track.id)}>
          Remover
        </Button>
      </div>
    </article>
  );
}

export function MusicLab() {
  const [albumId, setAlbumId] = useState('');
  const [token, setToken] = useState('');
  const [catalog, setCatalog] = useState<CatalogTrack[]>([]);
  const [tracks, setTracks] = useState<AlbumTrack[]>([]);
  const [message, setMessage] = useState<{ tone: Tone; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadArtist, setUploadArtist] = useState('');
  const [rights, setRights] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  const ready = Boolean(albumId.trim() && token.trim());

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch('/api/v1/music');
        if (!response.ok) return;
        const data = (await response.json()) as { tracks: CatalogTrack[] };
        setCatalog(data.tracks);
      } catch {
        setMessage({ tone: 'danger', text: 'Não foi possível carregar o catálogo.' });
      }
    })();
  }, []);

  const loadTracks = useCallback(async () => {
    if (!ready) return;
    const response = await fetch(`/api/v1/albums/${encodeURIComponent(albumId.trim())}/music`, {
      headers: { authorization: `Bearer ${token.trim()}` },
    });

    if (!response.ok) {
      setMessage({ tone: 'danger', text: await errorMessage(response) });
      return;
    }

    const data = (await response.json()) as { tracks: AlbumTrack[] };
    setTracks(data.tracks);
  }, [albumId, ready, token]);

  async function addCatalog(trackId: string) {
    if (!ready) return;
    setBusy(true);
    setMessage({ tone: 'info', text: 'Gerando o clipe de 30 s…' });

    try {
      const response = await fetch(`/api/v1/albums/${encodeURIComponent(albumId.trim())}/music`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token.trim()}`,
        },
        body: JSON.stringify({ trackId }),
      });

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      await loadTracks();
      setMessage({ tone: 'success', text: 'Faixa adicionada com clipe próprio.' });
    } finally {
      setBusy(false);
    }
  }

  async function waitForAsset(assetId: string): Promise<'READY' | 'FAILED'> {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const response = await fetch(`/api/v1/assets/${assetId}`, {
        headers: { authorization: `Bearer ${token.trim()}` },
      });
      if (!response.ok) return 'FAILED';
      const data = (await response.json()) as { asset: { status: string; error: string | null } };
      if (data.asset.status === 'READY') return 'READY';
      if (data.asset.status === 'FAILED') {
        setMessage({
          tone: 'danger',
          text: data.asset.error ?? 'O áudio falhou no processamento.',
        });
        return 'FAILED';
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return 'FAILED';
  }

  async function upload() {
    if (!ready || !file || !uploadTitle.trim() || !rights) return;
    setBusy(true);
    setMessage({ tone: 'info', text: 'Enviando o áudio…' });

    try {
      const presign = await fetch('/api/v1/assets/presign', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token.trim()}`,
        },
        body: JSON.stringify({
          albumId: albumId.trim(),
          kind: 'AUDIO',
          mime: file.type || 'audio/mpeg',
          bytes: file.size,
          filename: file.name,
        }),
      });

      if (!presign.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(presign) });
        return;
      }

      const data = (await presign.json()) as {
        asset: { id: string };
        upload: { url: string; method: 'PUT'; headers: Record<string, string> };
      };

      const put = await fetch(data.upload.url, {
        method: data.upload.method,
        headers: data.upload.headers,
        body: file,
      });
      if (!put.ok) {
        setMessage({ tone: 'danger', text: 'O storage recusou o upload.' });
        return;
      }

      const commit = await fetch(`/api/v1/assets/${data.asset.id}/commit`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token.trim()}`,
        },
        body: JSON.stringify({}),
      });
      if (!commit.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(commit) });
        return;
      }

      setMessage({ tone: 'info', text: 'Processando o áudio…' });
      const status = await waitForAsset(data.asset.id);
      if (status !== 'READY') return;

      const response = await fetch(`/api/v1/albums/${encodeURIComponent(albumId.trim())}/music`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token.trim()}`,
        },
        body: JSON.stringify({
          assetId: data.asset.id,
          title: uploadTitle.trim(),
          artist: uploadArtist.trim() || undefined,
          rightsConfirmed: true,
        }),
      });

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      setUploadTitle('');
      setUploadArtist('');
      setRights(false);
      setFile(null);
      await loadTracks();
      setMessage({ tone: 'success', text: 'Áudio enviado, aprovado e adicionado à trilha.' });
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha no envio do áudio.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function updateClip(id: string, patch: { startMs: number; endMs: number }) {
    setBusy(true);
    try {
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/music/${id}`,
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${token.trim()}`,
          },
          body: JSON.stringify(patch),
        },
      );

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      await loadTracks();
      setMessage({ tone: 'success', text: 'Trecho atualizado e clipe regerado.' });
    } finally {
      setBusy(false);
    }
  }

  async function removeTrack(id: string) {
    setBusy(true);
    try {
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/music/${id}`,
        {
          method: 'DELETE',
          headers: { authorization: `Bearer ${token.trim()}` },
        },
      );

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      await loadTracks();
      setMessage({ tone: 'success', text: 'Faixa removida e clipe apagado.' });
    } finally {
      setBusy(false);
    }
  }

  async function move(id: string, direction: -1 | 1) {
    const index = tracks.findIndex((track) => track.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= tracks.length) return;

    const ids = tracks.map((track) => track.id);
    [ids[index], ids[target]] = [ids[target] as string, ids[index] as string];

    setBusy(true);
    try {
      const response = await fetch(
        `/api/v1/albums/${encodeURIComponent(albumId.trim())}/music/reorder`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${token.trim()}`,
          },
          body: JSON.stringify({ ids }),
        },
      );

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      await loadTracks();
    } finally {
      setBusy(false);
    }
  }

  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório · Etapa 7</p>
        <h1 className={styles.title}>
          Música do <em>livro</em>
        </h1>
        <p className={styles.lede}>
          Escolha uma faixa do catálogo ou envie um áudio seu. Cada seleção gera um clipe AAC de até
          30 segundos com crédito e licença; o livro usa os spreads <code>l23</code> e{' '}
          <code>l24</code>.
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="music-credentials">
        <h2 id="music-credentials" className={styles.panelTitle}>
          Álbum
        </h2>
        <div className={styles.fields}>
          <Field id="music-album" label="albumId" hint="O id devolvido na criação do álbum.">
            <Input
              id="music-album"
              value={albumId}
              onChange={(event) => setAlbumId(event.target.value)}
              placeholder="clx…"
              autoComplete="off"
            />
          </Field>
          <Field id="music-token" label="editToken" hint="Bearer exibido uma única vez.">
            <Input
              id="music-token"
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
            onClick={loadTracks}
            disabled={!ready || busy}
            loading={busy && tracks.length === 0}
          >
            Carregar trilha
          </Button>
        </div>
        {message ? (
          <Alert tone={message.tone} className={styles.message}>
            {message.text}
          </Alert>
        ) : null}
      </section>

      <div className={styles.columns}>
        <section className={styles.column} aria-labelledby="catalog-title">
          <h2 id="catalog-title" className={styles.sectionTitle}>
            Catálogo curado
          </h2>
          {catalog.length === 0 ? (
            <p className={styles.empty}>
              Nenhuma faixa ativa. Rode <code>npm run db:seed</code> para registrar o catálogo de
              demonstração.
            </p>
          ) : (
            <ul className={styles.catalog}>
              {catalog.map((track) => (
                <li key={track.id} className={styles.catalogItem}>
                  <div>
                    <strong>{track.title}</strong>
                    <span>
                      {track.artist} · {track.license} · clipe de {track.clipMs / 1000}s
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!ready || busy}
                    onClick={() => addCatalog(track.id)}
                  >
                    Adicionar
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <section className={styles.upload} aria-labelledby="upload-title">
            <h2 id="upload-title" className={styles.sectionTitle}>
              Enviar áudio do criador
            </h2>
            <p className={styles.warning}>
              Ao enviar, você declara ter direito de usar este áudio. O arquivo precisa estar em
              formato suportado (MP3, M4A, OGG ou WAV) e é processado no servidor.
            </p>
            <div className={styles.uploadFields}>
              <label>
                arquivo
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
              </label>
              <label>
                título
                <input
                  type="text"
                  value={uploadTitle}
                  maxLength={120}
                  onChange={(event) => setUploadTitle(event.target.value)}
                  placeholder="Voz da varanda"
                />
              </label>
              <label>
                artista (opcional)
                <input
                  type="text"
                  value={uploadArtist}
                  maxLength={120}
                  onChange={(event) => setUploadArtist(event.target.value)}
                  placeholder="Ana"
                />
              </label>
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={rights}
                  onChange={(event) => setRights(event.target.checked)}
                />
                Tenho direito de usar este áudio.
              </label>
            </div>
            <Button
              type="button"
              onClick={upload}
              disabled={!ready || busy || !file || !uploadTitle.trim() || !rights}
              loading={busy}
            >
              Enviar e adicionar
            </Button>
          </section>
        </section>

        <section className={styles.column} aria-labelledby="tracks-title">
          <h2 id="tracks-title" className={styles.sectionTitle}>
            Trilha do álbum
          </h2>
          {tracks.length === 0 ? (
            <p className={styles.empty}>
              Nenhuma faixa escolhida. O livro ainda compõe sem música; ao adicionar, os spreads{' '}
              <code>l23</code>/<code>l24</code> entram depois da abertura.
            </p>
          ) : (
            <div className={styles.tracks}>
              {tracks.map((track, index) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={index}
                  total={tracks.length}
                  busy={busy}
                  onUpdate={updateClip}
                  onRemove={removeTrack}
                  onMove={move}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <footer className={styles.footer}>
        <p>
          Serviço em <code>src/server/services/music-service.ts</code>. O clipe é um arquivo
          separado no storage; a URL assinada nunca aponta para a faixa inteira. Faixas do catálogo
          vêm de <code>MusicTrack</code>; uploads usam o asset de áudio do próprio álbum.
        </p>
      </footer>
    </ThemeScope>
  );
}
