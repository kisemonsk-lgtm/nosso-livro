'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Input, Spinner } from '@/components/ui';
import type { ReportList, ReportView } from '@/server/services/report-service';
import { albumPath, api, type Credentials, type UiMessage } from './api';
import styles from './reports-panel.module.css';

const REASON_LABEL: Record<ReportView['reason'], string> = {
  PRIVACY: 'Privacidade ou dados pessoais',
  HARASSMENT: 'Assédio, ameaça ou constrangimento',
  COPYRIGHT: 'Direitos autorais',
  OTHER: 'Outro problema',
};

const STATUS_LABEL: Record<ReportView['status'], string> = {
  OPEN: 'aberta',
  REVIEWING: 'em análise',
  ACTIONED: 'resolvida',
  DISMISSED: 'arquivada',
};

const STATUS_TONE = {
  OPEN: 'danger',
  REVIEWING: 'warning',
  ACTIONED: 'success',
  DISMISSED: 'neutral',
} as const;

function formatDate(value: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function ReportsPanel({
  credentials,
  notify,
  refresh,
}: {
  credentials: Credentials;
  notify: (message: UiMessage | null) => void;
  refresh?: () => Promise<void>;
}) {
  const [data, setData] = useState<ReportList | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const response = await api<{ reports: ReportList }>(
        credentials,
        albumPath(credentials, '/reports'),
      );
      setData(response.reports);
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível ler as denúncias.',
      });
    } finally {
      setLoading(false);
    }
  }, [credentials, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function resolve(
    report: ReportView,
    status: 'REVIEWING' | 'ACTIONED' | 'DISMISSED',
    unpublish = false,
  ) {
    if (
      unpublish &&
      !window.confirm(
        'Despublicar o livro agora? O link deixa de funcionar para todos os leitores. O conteúdo continua salvo para edição.',
      )
    ) {
      return;
    }

    setBusy(report.id);
    try {
      await api(credentials, albumPath(credentials, `/reports/${report.id}`), {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          resolutionNote: notes[report.id]?.trim() || undefined,
          unpublish,
        }),
      });

      notify({
        tone: 'success',
        text: unpublish ? 'Denúncia resolvida e livro despublicado.' : 'Denúncia atualizada.',
      });
      await load();
      if (refresh) await refresh();
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível atualizar a denúncia.',
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="reports-title">
      <div className={styles.head}>
        <div>
          <h3 id="reports-title" className={styles.title}>
            Denúncias
          </h3>
          <p className={styles.hint}>
            Quem recebeu o link pode apontar um problema sem se identificar. Você decide entre
            arquivar, marcar em análise ou despublicar. Nenhum dado de quem denunciou é coletado.
          </p>
        </div>
        {data ? (
          <Badge tone={data.open > 0 ? 'danger' : data.reviewing > 0 ? 'warning' : 'success'}>
            {data.open + data.reviewing} em aberto
          </Badge>
        ) : null}
      </div>

      {loading ? (
        <Spinner label="Lendo denúncias…" />
      ) : data ? (
        <>
          <dl className={styles.stats}>
            <div>
              <dt>abertas</dt>
              <dd>{data.open}</dd>
            </div>
            <div>
              <dt>em análise</dt>
              <dd>{data.reviewing}</dd>
            </div>
            <div>
              <dt>resolvidas</dt>
              <dd>{data.actioned}</dd>
            </div>
            <div>
              <dt>arquivadas</dt>
              <dd>{data.dismissed}</dd>
            </div>
          </dl>

          {data.reports.length === 0 ? (
            <p className={styles.empty}>Nenhuma denúncia recebida até agora.</p>
          ) : (
            <ul className={styles.list}>
              {data.reports.map((report) => {
                const pending = report.status === 'OPEN' || report.status === 'REVIEWING';
                return (
                  <li key={report.id} className={styles.item}>
                    <div className={styles.itemHead}>
                      <div>
                        <strong className={styles.reason}>{REASON_LABEL[report.reason]}</strong>
                        <p className={styles.meta}>
                          {formatDate(report.createdAt)} · denúncia {report.id.slice(0, 8)}
                        </p>
                      </div>
                      <Badge tone={STATUS_TONE[report.status]}>{STATUS_LABEL[report.status]}</Badge>
                    </div>

                    {report.details ? <p className={styles.details}>{report.details}</p> : null}

                    {report.status === 'OPEN' ? (
                      <div className={styles.inlineAction}>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => resolve(report, 'REVIEWING')}
                          loading={busy === report.id}
                          disabled={busy !== null}
                        >
                          Marcar em análise
                        </Button>
                      </div>
                    ) : null}

                    {pending ? (
                      <>
                        <label className={styles.noteLabel} htmlFor={`report-note-${report.id}`}>
                          Providência (opcional)
                        </label>
                        <Input
                          id={`report-note-${report.id}`}
                          value={notes[report.id] ?? ''}
                          onChange={(event) =>
                            setNotes((current) => ({
                              ...current,
                              [report.id]: event.target.value,
                            }))
                          }
                          placeholder="Ex.: conversei com a família e ajustei a página."
                          maxLength={1000}
                        />
                        <div className={styles.actions}>
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() => resolve(report, 'ACTIONED', true)}
                            loading={busy === report.id}
                            disabled={busy !== null}
                          >
                            Resolver e despublicar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => resolve(report, 'ACTIONED')}
                            loading={busy === report.id}
                            disabled={busy !== null}
                          >
                            Marcar resolvida
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => resolve(report, 'DISMISSED')}
                            loading={busy === report.id}
                            disabled={busy !== null}
                          >
                            Arquivar sem ação
                          </Button>
                        </div>
                      </>
                    ) : (
                      <p className={styles.resolution}>
                        {report.resolutionNote
                          ? `Providência: ${report.resolutionNote}`
                          : 'Denúncia encerrada sem observação.'}
                        {report.resolvedAt ? ` · ${formatDate(report.resolvedAt)}` : ''}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <Alert tone="danger">Não foi possível ler as denúncias.</Alert>
      )}
    </section>
  );
}
