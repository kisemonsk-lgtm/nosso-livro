'use client';

import { useState, type FormEvent } from 'react';
import { Alert, Badge, Button, Field, Input, Select, Textarea, ThemeScope } from '@/components/ui';
import { albumPath, api, type Credentials } from '@/app/criar/api';
import type { ReportReason } from '@/server/domain';
import type { AuditView, ObservabilitySnapshot } from '@/server/services/observability-service';
import type { ReportList, ReportView } from '@/server/services/report-service';
import type { RetentionPlan, RetentionReport } from '@/server/services/retention-service';
import styles from './trust.module.css';

type Tone = 'info' | 'success' | 'danger' | 'warning';
type Busy = string | null;

interface Message {
  tone: Tone;
  text: string;
}

const REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'PRIVACY', label: 'Privacidade / dados pessoais' },
  { value: 'HARASSMENT', label: 'Assédio / ameaça' },
  { value: 'COPYRIGHT', label: 'Direitos autorais' },
  { value: 'OTHER', label: 'Outro' },
];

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

async function errorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: string; error?: string };
    return payload.message ?? payload.error ?? `Erro ${response.status}.`;
  } catch {
    return `Erro ${response.status}.`;
  }
}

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

function JsonBlock({ value }: { value: unknown }) {
  return <pre className={styles.json}>{JSON.stringify(value, null, 2)}</pre>;
}

export function TrustLab() {
  const [albumId, setAlbumId] = useState('');
  const [editToken, setEditToken] = useState('');
  const credentials: Credentials | null =
    albumId.trim() && editToken.trim()
      ? { albumId: albumId.trim(), editToken: editToken.trim() }
      : null;

  const [publicToken, setPublicToken] = useState('');
  const [reason, setReason] = useState<ReportReason>('PRIVACY');
  const [details, setDetails] = useState('');
  const [publicReport, setPublicReport] = useState<ReportView | null>(null);
  const [publicMessage, setPublicMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  const [reports, setReports] = useState<ReportList | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [audit, setAudit] = useState<AuditView[] | null>(null);

  const [maintenanceKey, setMaintenanceKey] = useState('');
  const [plan, setPlan] = useState<RetentionPlan | null>(null);
  const [retention, setRetention] = useState<RetentionReport | null>(null);
  const [maintenanceMessage, setMaintenanceMessage] = useState<Message | null>(null);

  const [observability, setObservability] = useState<{
    snapshot: ObservabilitySnapshot;
    audit: AuditView[];
  } | null>(null);

  const [headers, setHeaders] = useState<Array<{ key: string; value: string }> | null>(null);
  const [headersMessage, setHeadersMessage] = useState<Message | null>(null);

  const [confirmSlug, setConfirmSlug] = useState('');
  const [purgeResult, setPurgeResult] = useState<Record<string, unknown> | null>(null);
  const [purgeMessage, setPurgeMessage] = useState<Message | null>(null);

  function maintenanceHeaders(): HeadersInit {
    return { 'x-maintenance-key': maintenanceKey.trim() };
  }

  async function sendPublicReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!publicToken.trim()) return;
    setBusy('public-report');
    setPublicMessage(null);
    setPublicReport(null);

    try {
      const response = await fetch(
        `/api/v1/publications/${encodeURIComponent(publicToken.trim())}/report`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ reason, details: details.trim() || undefined }),
          cache: 'no-store',
        },
      );

      if (!response.ok) {
        setPublicMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const data = (await response.json()) as { report: ReportView };
      setPublicReport(data.report);
      setPublicMessage({
        tone: 'success',
        text: 'Denúncia criada. Ela aparece no painel do criador sem identificar quem denunciou.',
      });
    } catch (error) {
      setPublicMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function loadReports() {
    if (!credentials) return;
    setBusy('reports');
    try {
      const data = await api<{ reports: ReportList }>(
        credentials,
        albumPath(credentials, '/reports'),
      );
      setReports(data.reports);
    } catch (error) {
      setPublicMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível ler as denúncias.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function resolveReport(
    report: ReportView,
    status: 'REVIEWING' | 'ACTIONED' | 'DISMISSED',
    unpublish = false,
  ) {
    if (!credentials) return;
    if (
      unpublish &&
      !window.confirm(
        'Despublicar o livro agora? O link deixa de funcionar para todos os leitores.',
      )
    ) {
      return;
    }

    setBusy(`report-${report.id}`);
    try {
      await api(credentials, albumPath(credentials, `/reports/${report.id}`), {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          resolutionNote: notes[report.id]?.trim() || undefined,
          unpublish,
        }),
      });
      setPublicMessage({ tone: 'success', text: 'Denúncia atualizada.' });
      await loadReports();
      await loadAudit();
    } catch (error) {
      setPublicMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível atualizar a denúncia.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function loadAudit() {
    if (!credentials) return;
    setBusy('audit');
    try {
      const data = await api<{ audit: { albumId: string; audit: AuditView[] } }>(
        credentials,
        albumPath(credentials, '/audit'),
      );
      setAudit(data.audit.audit);
    } catch (error) {
      setPublicMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível ler a auditoria.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function inspectHeaders() {
    setBusy('headers');
    setHeadersMessage(null);
    try {
      const response = await fetch('/confianca', { cache: 'no-store' });
      if (!response.ok) {
        setHeadersMessage({ tone: 'danger', text: `Resposta ${response.status}.` });
        return;
      }
      const wanted = [
        'content-security-policy',
        'strict-transport-security',
        'referrer-policy',
        'x-frame-options',
        'x-content-type-options',
        'permissions-policy',
        'cross-origin-opener-policy',
        'x-robots-tag',
      ];
      setHeaders(
        wanted.map((key) => ({
          key,
          value: response.headers.get(key) ?? '(ausente)',
        })),
      );
      setHeadersMessage({ tone: 'success', text: 'Cabeçalhos lidos da página /confianca.' });
    } catch (error) {
      setHeadersMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha ao ler os cabeçalhos.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function loadPlan() {
    setBusy('plan');
    setMaintenanceMessage(null);
    setRetention(null);
    try {
      const response = await fetch('/api/v1/maintenance/retention', {
        headers: maintenanceHeaders(),
        cache: 'no-store',
      });
      if (!response.ok) {
        setMaintenanceMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }
      const data = (await response.json()) as { plan: RetentionPlan };
      setPlan(data.plan);
      setMaintenanceMessage({
        tone: 'info',
        text: `Plano: ${data.plan.albums.length} álbuns, ${data.plan.assets.length} assets, ${data.plan.storageObjects} objetos de storage.`,
      });
    } catch (error) {
      setMaintenanceMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function runRetention(dryRun: boolean) {
    setBusy(dryRun ? 'dry-run' : 'run');
    setMaintenanceMessage(null);
    try {
      const response = await fetch('/api/v1/maintenance/retention', {
        method: 'POST',
        headers: { ...maintenanceHeaders(), 'content-type': 'application/json' },
        body: JSON.stringify({ dryRun }),
        cache: 'no-store',
      });
      if (!response.ok) {
        setMaintenanceMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }
      const data = (await response.json()) as { report: RetentionReport };
      setRetention(data.report);
      setPlan(data.report.plan);
      setMaintenanceMessage({
        tone: data.report.warnings.length > 0 ? 'warning' : 'success',
        text: dryRun
          ? 'Simulação concluída; nada foi apagado.'
          : `Retenção executada: ${data.report.purgedAlbums} álbuns e ${data.report.purgedAssets} assets purgados.`,
      });
    } catch (error) {
      setMaintenanceMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function loadObservability() {
    setBusy('observability');
    setMaintenanceMessage(null);
    try {
      const response = await fetch('/api/v1/maintenance/observability', {
        headers: maintenanceHeaders(),
        cache: 'no-store',
      });
      if (!response.ok) {
        setMaintenanceMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }
      const data = (await response.json()) as {
        snapshot: ObservabilitySnapshot;
        audit: AuditView[];
      };
      setObservability(data);
    } catch (error) {
      setMaintenanceMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Falha de rede.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function purgeAlbum() {
    if (!credentials) return;
    if (
      !window.confirm(
        'Excluir o álbum definitivamente? Banco, fotos, variantes e clipes serão apagados sem recuperação.',
      )
    ) {
      return;
    }

    setBusy('purge');
    setPurgeMessage(null);
    setPurgeResult(null);
    try {
      const data = await api<Record<string, unknown>>(
        credentials,
        albumPath(credentials, '/purge'),
        {
          method: 'POST',
          body: JSON.stringify({ confirmSlug }),
        },
      );
      setPurgeResult(data);
      setPurgeMessage({
        tone: 'success',
        text: 'Exclusão definitiva concluída. A auditoria sobrevive sem o conteúdo.',
      });
    } catch (error) {
      setPurgeMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível excluir o álbum.',
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório — Etapa 13</p>
        <h1 className={styles.title}>
          Confiança <em>sob inspeção</em>
        </h1>
        <p className={styles.lede}>
          Teste denúncia anônima, resolução pelo criador, auditoria, retenção com dry-run,
          observabilidade protegida, cabeçalhos de segurança e exclusão definitiva. Nada aqui usa
          dados de exemplo embutidos.
        </p>
        <p className={styles.headerLinks}>
          <a href="/confianca">Página pública de confiança</a>
          <a href="/criar">Voltar para a criação</a>
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="headers-title">
        <div className={styles.panelHead}>
          <div>
            <h2 id="headers-title" className={styles.panelTitle}>
              Cabeçalhos de segurança
            </h2>
            <p className={styles.hint}>
              Lê a resposta real de <code>/confianca</code>; útil para conferir CSP, HSTS e{' '}
              <code>no-store</code> no build de produção.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={inspectHeaders}
            loading={busy === 'headers'}
            disabled={busy !== null}
          >
            Inspecionar
          </Button>
        </div>
        {headersMessage ? (
          <Alert tone={headersMessage.tone} className={styles.message}>
            {headersMessage.text}
          </Alert>
        ) : null}
        {headers ? (
          <dl className={styles.headers}>
            {headers.map((header) => (
              <div key={header.key}>
                <dt>{header.key}</dt>
                <dd>{header.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </section>

      <section className={styles.panel} aria-labelledby="public-report-title">
        <h2 id="public-report-title" className={styles.panelTitle}>
          Denúncia pública
        </h2>
        <p className={styles.hint}>
          Use um publicToken ativo. A denúncia não pede identificação e não guarda IP.
        </p>
        <form className={styles.form} onSubmit={sendPublicReport}>
          <div className={styles.fields}>
            <Field id="lab-public-token" label="publicToken">
              <Input
                id="lab-public-token"
                value={publicToken}
                onChange={(event) => setPublicToken(event.target.value)}
                placeholder="pub_…"
                autoComplete="off"
              />
            </Field>
            <Field id="lab-report-reason" label="Motivo">
              <Select
                id="lab-report-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value as ReportReason)}
              >
                {REASONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field id="lab-report-details" label="Descrição" hint="Opcional, até 2.000 caracteres.">
            <Textarea
              id="lab-report-details"
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              maxLength={2000}
              rows={3}
            />
          </Field>
          <div className={styles.actions}>
            <Button
              type="submit"
              loading={busy === 'public-report'}
              disabled={busy !== null || !publicToken.trim()}
            >
              Enviar denúncia
            </Button>
            <a
              className={styles.link}
              href={publicToken.trim() ? `/a/${publicToken.trim()}/denunciar` : '#'}
            >
              Abrir formulário público
            </a>
          </div>
        </form>
        {publicMessage ? (
          <Alert tone={publicMessage.tone} className={styles.message}>
            {publicMessage.text}
          </Alert>
        ) : null}
        {publicReport ? <JsonBlock value={publicReport} /> : null}
      </section>

      <section className={styles.panel} aria-labelledby="owner-title">
        <h2 id="owner-title" className={styles.panelTitle}>
          Painel do criador
        </h2>
        <div className={styles.fields}>
          <Field id="lab-album" label="albumId">
            <Input
              id="lab-album"
              value={albumId}
              onChange={(event) => setAlbumId(event.target.value)}
              autoComplete="off"
            />
          </Field>
          <Field id="lab-edit-token" label="editToken">
            <Input
              id="lab-edit-token"
              value={editToken}
              onChange={(event) => setEditToken(event.target.value)}
              placeholder="edt_…"
              autoComplete="off"
            />
          </Field>
        </div>
        <div className={styles.actions}>
          <Button
            type="button"
            onClick={loadReports}
            loading={busy === 'reports'}
            disabled={busy !== null || !credentials}
          >
            Ler denúncias
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={loadAudit}
            loading={busy === 'audit'}
            disabled={busy !== null || !credentials}
          >
            Ler auditoria
          </Button>
        </div>

        {reports ? (
          <>
            <div className={styles.summary}>
              <Badge tone={reports.open + reports.reviewing > 0 ? 'danger' : 'success'}>
                {reports.total} denúncias
              </Badge>
              <span>
                {reports.open} abertas · {reports.reviewing} em análise · {reports.actioned}{' '}
                resolvidas · {reports.dismissed} arquivadas
              </span>
            </div>
            {reports.reports.length === 0 ? (
              <p className={styles.empty}>Nenhuma denúncia.</p>
            ) : (
              <ul className={styles.reports}>
                {reports.reports.map((report) => {
                  const pending = report.status === 'OPEN' || report.status === 'REVIEWING';
                  return (
                    <li key={report.id} className={styles.report}>
                      <div className={styles.reportHead}>
                        <div>
                          <strong>
                            {REASONS.find((item) => item.value === report.reason)?.label}
                          </strong>
                          <p className={styles.meta}>
                            {formatDate(report.createdAt)} · {report.id.slice(0, 8)}
                          </p>
                        </div>
                        <Badge tone={STATUS_TONE[report.status]}>
                          {STATUS_LABEL[report.status]}
                        </Badge>
                      </div>
                      {report.details ? <p className={styles.details}>{report.details}</p> : null}
                      {pending ? (
                        <>
                          <Input
                            className={styles.note}
                            value={notes[report.id] ?? ''}
                            onChange={(event) =>
                              setNotes((current) => ({
                                ...current,
                                [report.id]: event.target.value,
                              }))
                            }
                            placeholder="Providência (opcional)"
                            maxLength={1000}
                          />
                          <div className={styles.actions}>
                            {report.status === 'OPEN' ? (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => resolveReport(report, 'REVIEWING')}
                                loading={busy === `report-${report.id}`}
                                disabled={busy !== null}
                              >
                                Em análise
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              onClick={() => resolveReport(report, 'ACTIONED', true)}
                              loading={busy === `report-${report.id}`}
                              disabled={busy !== null}
                            >
                              Resolver + despublicar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => resolveReport(report, 'ACTIONED')}
                              loading={busy === `report-${report.id}`}
                              disabled={busy !== null}
                            >
                              Resolver
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => resolveReport(report, 'DISMISSED')}
                              loading={busy === `report-${report.id}`}
                              disabled={busy !== null}
                            >
                              Arquivar
                            </Button>
                          </div>
                        </>
                      ) : (
                        <p className={styles.resolution}>
                          {report.resolutionNote ?? 'Encerrada sem observação.'}
                          {report.resolvedAt ? ` · ${formatDate(report.resolvedAt)}` : ''}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        ) : null}

        {audit ? (
          <div className={styles.auditBox}>
            <h3 className={styles.subTitle}>Auditoria recente</h3>
            {audit.length === 0 ? (
              <p className={styles.empty}>Sem eventos.</p>
            ) : (
              <ul className={styles.audit}>
                {audit.map((entry) => (
                  <li key={entry.id}>
                    <code>{entry.action}</code>
                    <span>
                      {entry.actorType} · {entry.entityType} · {formatDate(entry.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </section>

      <section className={styles.panel} aria-labelledby="retention-title">
        <h2 id="retention-title" className={styles.panelTitle}>
          Retenção e limpeza
        </h2>
        <p className={styles.hint}>
          Exige <code>MAINTENANCE_SECRET</code>. O GET mostra o plano; o POST sem dry-run apaga de
          verdade. Toda execução fica na auditoria.
        </p>
        <Field id="lab-maintenance" label="x-maintenance-key">
          <Input
            id="lab-maintenance"
            type="password"
            value={maintenanceKey}
            onChange={(event) => setMaintenanceKey(event.target.value)}
            autoComplete="off"
          />
        </Field>
        <div className={styles.actions}>
          <Button
            type="button"
            variant="secondary"
            onClick={loadPlan}
            loading={busy === 'plan'}
            disabled={busy !== null || !maintenanceKey.trim()}
          >
            Ver plano
          </Button>
          <Button
            type="button"
            onClick={() => runRetention(true)}
            loading={busy === 'dry-run'}
            disabled={busy !== null || !maintenanceKey.trim()}
          >
            Simular
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => runRetention(false)}
            loading={busy === 'run'}
            disabled={busy !== null || !maintenanceKey.trim()}
          >
            Executar retenção
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={loadObservability}
            loading={busy === 'observability'}
            disabled={busy !== null || !maintenanceKey.trim()}
          >
            Observabilidade
          </Button>
        </div>
        {maintenanceMessage ? (
          <Alert tone={maintenanceMessage.tone} className={styles.message}>
            {maintenanceMessage.text}
          </Alert>
        ) : null}
        {plan ? (
          <>
            <div className={styles.summary}>
              <Badge tone={plan.albums.length + plan.assets.length > 0 ? 'warning' : 'success'}>
                {plan.albums.length} álbuns · {plan.assets.length} assets
              </Badge>
              <span>
                {plan.expiredDrafts} rascunhos vencidos · {plan.resolvedReports} denúncias antigas ·{' '}
                {plan.storageObjects} objetos
              </span>
            </div>
            <JsonBlock value={plan} />
          </>
        ) : null}
        {retention ? (
          <div className={styles.auditBox}>
            <h3 className={styles.subTitle}>Resultado</h3>
            <JsonBlock value={retention} />
          </div>
        ) : null}
        {observability ? (
          <div className={styles.auditBox}>
            <h3 className={styles.subTitle}>Retrato de observabilidade</h3>
            <JsonBlock value={observability} />
          </div>
        ) : null}
      </section>

      <section className={`${styles.panel} ${styles.dangerPanel}`} aria-labelledby="purge-title">
        <h2 id="purge-title" className={styles.panelTitle}>
          Exclusão definitiva
        </h2>
        <p className={styles.hint}>
          Digite o slug do álbum. A operação apaga banco, originais, variantes e clipes; não há
          desfazer. A auditoria sobrevive com slug e contagens, sem o conteúdo.
        </p>
        <Field id="lab-confirm-slug" label="confirmSlug">
          <Input
            id="lab-confirm-slug"
            value={confirmSlug}
            onChange={(event) => setConfirmSlug(event.target.value)}
            autoComplete="off"
          />
        </Field>
        <div className={styles.actions}>
          <Button
            type="button"
            variant="danger"
            onClick={purgeAlbum}
            loading={busy === 'purge'}
            disabled={busy !== null || !credentials || !confirmSlug.trim()}
          >
            Excluir álbum definitivamente
          </Button>
        </div>
        {purgeMessage ? (
          <Alert tone={purgeMessage.tone} className={styles.message}>
            {purgeMessage.text}
          </Alert>
        ) : null}
        {purgeResult ? <JsonBlock value={purgeResult} /> : null}
      </section>

      <footer className={styles.footer}>
        <p>
          Rotas protegidas usam <code>x-maintenance-key</code>; rotas do criador usam Bearer. Se{' '}
          <code>MAINTENANCE_SECRET</code> não estiver configurado, a manutenção responde 503 e o
          laboratório mostra o erro real.
        </p>
      </footer>
    </ThemeScope>
  );
}
