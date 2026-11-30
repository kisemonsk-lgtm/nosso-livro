'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Field, Input, Select, Spinner } from '@/components/ui';
import type { AlbumTrackView, CatalogTrackView } from '@/server/services/music-service';
import { ApiError, albumPath, api } from '../api';
import type { StepProps } from '../step-props';
import styles from '../wizard.module.css';

export function MusicStep({ credentials, refresh, notify }: StepProps) {
  const [catalog, setCatalog] = useState<CatalogTrackView[]>([]);
  const [tracks, setTracks] = useState<AlbumTrackView[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [trackId, setTrackId] = useState('');
  const [startSeconds, setStartSeconds] = useState(0);
  const [endSeconds, setEndSeconds] = useState(30);
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<{ tracks: CatalogTrackView[] }>(null, '/api/v1/music');
      setCatalog(data.tracks);
      setCatalogError(null);
    } catch (error) {
      setCatalogError(
        error instanceof Error ? error.message : 'Não foi possível carregar o catálogo.',
      );
    }

    try {
      const data = await api<{ tracks: AlbumTrackView[] }>(
        credentials,
        albumPath(credentials, '/music'),
      );
      setTracks(data.tracks);
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível carregar a trilha.',
      });
    } finally {
      setLoading(false);
    }
  }, [credentials, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (trackId || catalog.length === 0) return;
    const first = catalog[0];
    if (!first) return;
    setTrackId(first.id);
    setEndSeconds(Math.max(1, Math.min(30, Math.floor(first.durationMs / 1000))));
  }, [catalog, trackId]);

  const selected = catalog.find((track) => track.id === trackId) ?? null;

  function selectTrack(value: string) {
    setTrackId(value);
    const track = catalog.find((entry) => entry.id === value);
    if (track) {
      setEndSeconds(Math.max(1, Math.min(30, Math.floor(track.durationMs / 1000))));
    }
  }

  async function add() {
    if (!trackId) {
      notify({ tone: 'danger', text: 'Escolha uma faixa do catálogo.' });
      return;
    }

    if (
      !Number.isFinite(startSeconds) ||
      !Number.isFinite(endSeconds) ||
      endSeconds <= startSeconds
    ) {
      notify({ tone: 'danger', text: 'O fim do trecho precisa ser maior que o início.' });
      return;
    }

    setBusy(true);
    try {
      await api(credentials, albumPath(credentials, '/music'), {
        method: 'POST',
        body: JSON.stringify({
          trackId,
          startMs: Math.max(0, Math.round(startSeconds * 1000)),
          endMs: Math.max(1, Math.round(endSeconds * 1000)),
        }),
      });
      await load();
      await refresh();
      notify({ tone: 'success', text: 'Faixa adicionada à trilha do livro.' });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'audio_unavailable') {
        notify({
          tone: 'danger',
          text: 'O arquivo desta faixa ainda não está no storage. Escolha outra ou envie um áudio no laboratório de música.',
        });
      } else {
        notify({
          tone: 'danger',
          text: error instanceof Error ? error.message : 'Não foi possível adicionar a faixa.',
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(albumTrackId: string) {
    setRemovingId(albumTrackId);
    try {
      await api(credentials, albumPath(credentials, `/music/${encodeURIComponent(albumTrackId)}`), {
        method: 'DELETE',
      });
      await load();
      await refresh();
      notify({ tone: 'success', text: 'Faixa removida da trilha.' });
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível remover a faixa.',
      });
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div>
      <section className={styles.panel} aria-labelledby="music-current">
        <div className={styles.panelHead}>
          <div>
            <h3 id="music-current" className={styles.panelTitle}>
              Trilha do livro
            </h3>
            <p className={styles.panelHint}>
              Até 5 faixas, com clipes de no máximo 30 segundos e crédito de licença.
            </p>
          </div>
          <Badge tone={tracks.length > 0 ? 'success' : 'neutral'}>{tracks.length} de 5</Badge>
        </div>

        {loading ? (
          <Spinner label="Carregando trilha…" />
        ) : tracks.length === 0 ? (
          <p className={styles.empty}>
            Nenhuma faixa escolhida. A trilha é opcional: o livro funciona em silêncio.
          </p>
        ) : (
          <ul className={styles.trackList}>
            {tracks.map((track) => (
              <li key={track.id} className={styles.trackCard}>
                <div className={styles.trackHead}>
                  <div>
                    <p className={styles.trackTitle}>{track.title}</p>
                    <p className={styles.trackMeta}>
                      {track.artist ?? 'sem artista'} ·{' '}
                      {Math.round((track.endMs - track.startMs) / 1000)}s ·{' '}
                      {track.available ? 'clipe pronto' : 'clipe indisponível'}
                    </p>
                  </div>
                  <div className={styles.itemActions}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => remove(track.id)}
                      loading={removingId === track.id}
                      disabled={removingId !== null}
                    >
                      Remover
                    </Button>
                  </div>
                </div>
                {track.url ? (
                  <audio
                    className={styles.trackAudio}
                    controls
                    preload="none"
                    src={track.url}
                    aria-label={`Prévia de ${track.title}`}
                  />
                ) : null}
                <p className={styles.license}>
                  Licença: {track.license}
                  {track.licenseUrl ? (
                    <>
                      {' · '}
                      <a href={track.licenseUrl} target="_blank" rel="noreferrer">
                        ver termos
                      </a>
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="music-add">
        <div className={styles.panelHead}>
          <div>
            <h3 id="music-add" className={styles.panelTitle}>
              Escolher do catálogo
            </h3>
            <p className={styles.panelHint}>
              O catálogo é curado. Se uma faixa estiver sem arquivo, o envio é recusado com aviso.
            </p>
          </div>
        </div>

        {catalogError ? (
          <Alert tone="warning" title="Catálogo indisponível">
            {catalogError}
          </Alert>
        ) : null}

        {catalog.length === 0 && !catalogError ? (
          <p className={styles.empty}>O catálogo está vazio neste ambiente.</p>
        ) : (
          <>
            <div className={styles.grid3}>
              <Field id="music-track" label="Faixa">
                <Select
                  id="music-track"
                  value={trackId}
                  onChange={(event) => selectTrack(event.target.value)}
                >
                  {catalog.map((track) => (
                    <option key={track.id} value={track.id}>
                      {track.title} — {track.artist}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="music-start" label="Início (s)" hint="0 a duração da faixa.">
                <Input
                  id="music-start"
                  type="number"
                  min={0}
                  step={1}
                  value={startSeconds}
                  onChange={(event) => setStartSeconds(Number(event.target.value))}
                />
              </Field>
              <Field id="music-end" label="Fim (s)" hint="Máximo de 30 segundos por clipe.">
                <Input
                  id="music-end"
                  type="number"
                  min={1}
                  step={1}
                  value={endSeconds}
                  onChange={(event) => setEndSeconds(Number(event.target.value))}
                />
              </Field>
            </div>

            {selected ? (
              <p className={`${styles.small} ${styles.muted}`} style={{ marginTop: '0.6rem' }}>
                {selected.title} · {selected.artist} · {Math.round(selected.durationMs / 1000)}s ·{' '}
                licença {selected.license}
                {selected.licenseUrl ? (
                  <>
                    {' · '}
                    <a href={selected.licenseUrl} target="_blank" rel="noreferrer">
                      ver termos
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}

            <div className={styles.actions}>
              <Button
                type="button"
                onClick={add}
                loading={busy}
                disabled={busy || tracks.length >= 5}
              >
                Adicionar à trilha
              </Button>
              {tracks.length >= 5 ? (
                <span className={`${styles.small} ${styles.muted}`}>
                  Limite de 5 faixas atingido.
                </span>
              ) : null}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
