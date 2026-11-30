'use client';

import { useState, type FormEvent } from 'react';
import { Alert, Button, Field, Select, Textarea } from '@/components/ui';
import type { ReportReason } from '@/server/domain';
import type { ReportView } from '@/server/services/report-service';
import styles from './report.module.css';

const REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'PRIVACY', label: 'Privacidade ou dados pessoais' },
  { value: 'HARASSMENT', label: 'Assédio, ameaça ou constrangimento' },
  { value: 'COPYRIGHT', label: 'Direitos autorais ou uso indevido de imagem' },
  { value: 'OTHER', label: 'Outro problema' },
];

interface ApiErrorPayload {
  message?: string;
  error?: string;
}

async function readError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as ApiErrorPayload;
    return payload.message ?? payload.error ?? `Erro ${response.status}.`;
  } catch {
    return `Erro ${response.status}.`;
  }
}

export function ReportForm({ token, albumTitle }: { token: string; albumTitle: string | null }) {
  const [reason, setReason] = useState<ReportReason>('PRIVACY');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<ReportView | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const response = await fetch(`/api/v1/publications/${encodeURIComponent(token)}/report`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason, details: details.trim() || undefined }),
        cache: 'no-store',
      });

      if (!response.ok) {
        setError(await readError(response));
        return;
      }

      const data = (await response.json()) as { report: ReportView };
      setSent(data.report);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Falha de rede ao enviar a denúncia. Tente de novo.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <section className={styles.panel} aria-labelledby="report-sent">
        <Alert tone="success" title="Denúncia registrada">
          Recebemos o apontamento sobre “{albumTitle ?? 'Nosso livro'}”. O criador verá a denúncia
          no painel de revisão.
        </Alert>
        <dl className={styles.protocol}>
          <div>
            <dt>protocolo</dt>
            <dd>{sent.id}</dd>
          </div>
          <div>
            <dt>status</dt>
            <dd>aberta</dd>
          </div>
          <div>
            <dt>motivo</dt>
            <dd>{REASONS.find((item) => item.value === sent.reason)?.label ?? sent.reason}</dd>
          </div>
        </dl>
        <p className={styles.small}>
          Guarde o protocolo se precisar falar sobre esta denúncia. Não é possível acompanhar o
          status publicamente porque não coletamos nenhum contato.
        </p>
        <a className={styles.link} href={`/a/${token}`}>
          Voltar para o livro
        </a>
      </section>
    );
  }

  return (
    <section className={styles.panel} aria-labelledby="report-form-title">
      <h2 id="report-form-title" className={styles.panelTitle}>
        Conte o que aconteceu
      </h2>

      {error ? (
        <Alert tone="danger" className={styles.message}>
          {error}
        </Alert>
      ) : null}

      <form className={styles.form} onSubmit={submit}>
        <Field
          id="report-reason"
          label="Motivo"
          hint="Escolha a categoria que mais se aproxima do problema."
          required
        >
          <Select
            id="report-reason"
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

        <Field
          id="report-details"
          label="Descrição"
          hint={`Opcional, até 2.000 caracteres. ${details.length}/2000. Não inclua dados de terceiros.`}
        >
          <Textarea
            id="report-details"
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            maxLength={2000}
            rows={6}
            placeholder="Ex.: a página 3 mostra meu endereço sem autorização."
          />
        </Field>

        <div className={styles.actions}>
          <Button type="submit" loading={busy} disabled={busy}>
            Enviar denúncia
          </Button>
          <a className={styles.link} href={`/a/${token}`}>
            Cancelar
          </a>
        </div>
      </form>

      <p className={styles.small}>
        A denúncia é anônima e fica visível para quem criou o livro. Não há moderação externa
        automática nesta versão.
      </p>
    </section>
  );
}
