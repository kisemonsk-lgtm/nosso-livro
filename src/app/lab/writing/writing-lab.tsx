'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Field, Input, Select, Textarea, ThemeScope } from '@/components/ui';
import type { WritingResult } from '@/server/services/writing-service';
import {
  WRITING_KINDS,
  WRITING_KIND_LABEL,
  WRITING_LENGTHS,
  WRITING_LENGTH_LABEL,
  WRITING_MAX_NOTES,
  WRITING_TONES,
  WRITING_TONE_LABEL,
  type WritingKind,
  type WritingLength,
  type WritingTone,
} from '@/server/writing/types';
import styles from './writing.module.css';

const LETTER_KIND: Record<WritingKind, string> = {
  DEDICATION: 'DEDICATION',
  LETTER: 'LETTER',
  VOW: 'VOW',
  OPEN_WHEN: 'OPEN_WHEN',
  PLAYLIST_NOTE: 'PLAYLIST_NOTE',
  CAPTION: 'CUSTOM',
  CUSTOM: 'CUSTOM',
};

const TONE_HINT: Record<WritingTone, string> = {
  afetuoso: 'caloroso e próximo',
  saudade: 'nostálgico, sem exagero',
  engracado: 'leve, com humor',
  poetico: 'imagens e ritmo',
  direto: 'curto e sem rodeios',
};

async function errorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: string; error?: string };
    return payload.message ?? payload.error ?? `Erro ${response.status}.`;
  } catch {
    return `Erro ${response.status}.`;
  }
}

function quotaDate(value: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function WritingLab() {
  const [albumId, setAlbumId] = useState('');
  const [token, setToken] = useState('');
  const [kind, setKind] = useState<WritingKind>('LETTER');
  const [tone, setTone] = useState<WritingTone>('afetuoso');
  const [length, setLength] = useState<WritingLength>('medio');
  const [recipient, setRecipient] = useState('');
  const [signature, setSignature] = useState('');
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<WritingResult | null>(null);
  const [message, setMessage] = useState<{
    tone: 'info' | 'success' | 'danger';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedLetterId, setSavedLetterId] = useState<string | null>(null);

  const ready = Boolean(albumId.trim() && token.trim() && notes.trim());

  async function generate() {
    if (!ready) return;
    setBusy(true);
    setSavedLetterId(null);
    setMessage({ tone: 'info', text: 'Escrevendo uma sugestão a partir das suas notas…' });

    try {
      const response = await fetch(`/api/v1/albums/${encodeURIComponent(albumId.trim())}/writing`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token.trim()}`,
        },
        body: JSON.stringify({
          kind,
          tone,
          length,
          notes: notes.trim(),
          ...(recipient.trim() ? { recipient: recipient.trim() } : {}),
          ...(signature.trim() ? { signature: signature.trim() } : {}),
        }),
      });

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const data = (await response.json()) as WritingResult;
      setResult(data);
      setMessage({
        tone: 'success',
        text: `Sugestão pronta. Restam ${data.quota.remaining} de ${data.quota.limit} hoje.`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function saveAsLetter() {
    if (!result || !albumId.trim() || !token.trim()) return;
    setSaving(true);
    setMessage({ tone: 'info', text: 'Salvando a sugestão revisada como carta…' });

    const label = WRITING_KIND_LABEL[result.suggestion.kind];
    const title = `${label}${recipient.trim() ? ` para ${recipient.trim()}` : ''}`.slice(0, 120);

    try {
      const response = await fetch(`/api/v1/albums/${encodeURIComponent(albumId.trim())}/letters`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token.trim()}`,
        },
        body: JSON.stringify({
          kind: LETTER_KIND[result.suggestion.kind],
          title,
          body: result.suggestion.text,
          aiAssisted: true,
        }),
      });

      if (!response.ok) {
        setMessage({ tone: 'danger', text: await errorMessage(response) });
        return;
      }

      const data = (await response.json()) as { letter: { id: string } };
      setSavedLetterId(data.letter.id);
      setMessage({
        tone: 'success',
        text: `Carta salva e marcada como assistida por IA (${data.letter.id}).`,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório · Etapa 9</p>
        <h1 className={styles.title}>
          Escrita <em>assistida</em>
        </h1>
        <p className={styles.lede}>
          A IA parte apenas das suas notas. Ela não inventa nomes, datas ou acontecimentos, e o
          texto é sempre um rascunho: revise antes de salvar. Ao aceitar, a carta fica marcada como
          assistida por IA.
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="writing-credentials">
        <h2 id="writing-credentials" className={styles.panelTitle}>
          Álbum
        </h2>
        <div className={styles.fields}>
          <Field id="writing-album" label="albumId" hint="O id devolvido na criação do álbum.">
            <Input
              id="writing-album"
              value={albumId}
              onChange={(event) => setAlbumId(event.target.value)}
              placeholder="clx…"
              autoComplete="off"
            />
          </Field>
          <Field id="writing-token" label="editToken" hint="Bearer exibido uma única vez.">
            <Input
              id="writing-token"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="edt_…"
              autoComplete="off"
            />
          </Field>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="writing-brief">
        <h2 id="writing-brief" className={styles.panelTitle}>
          Pedido
        </h2>
        <div className={styles.fields}>
          <Field id="writing-kind" label="Tipo de texto">
            <Select
              id="writing-kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as WritingKind)}
            >
              {WRITING_KINDS.map((value) => (
                <option key={value} value={value}>
                  {WRITING_KIND_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="writing-tone" label="Tom" hint={TONE_HINT[tone]}>
            <Select
              id="writing-tone"
              value={tone}
              onChange={(event) => setTone(event.target.value as WritingTone)}
            >
              {WRITING_TONES.map((value) => (
                <option key={value} value={value}>
                  {WRITING_TONE_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="writing-length" label="Tamanho">
            <Select
              id="writing-length"
              value={length}
              onChange={(event) => setLength(event.target.value as WritingLength)}
            >
              {WRITING_LENGTHS.map((value) => (
                <option key={value} value={value}>
                  {WRITING_LENGTH_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="writing-recipient"
            label="Destinatário"
            hint="Opcional. Só use se estiver nas notas."
          >
            <Input
              id="writing-recipient"
              value={recipient}
              onChange={(event) => setRecipient(event.target.value)}
              placeholder="Ana"
              maxLength={80}
            />
          </Field>
          <Field id="writing-signature" label="Assinatura" hint="Opcional.">
            <Input
              id="writing-signature"
              value={signature}
              onChange={(event) => setSignature(event.target.value)}
              placeholder="Bê"
              maxLength={80}
            />
          </Field>
        </div>

        <div className={styles.notes}>
          <Field
            id="writing-notes"
            label="Notas do criador"
            hint={`Fatos, lembranças e detalhes. A IA não deve acrescentar nada. ${notes.length}/${WRITING_MAX_NOTES}`}
            required
          >
            <Textarea
              id="writing-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={7}
              maxLength={WRITING_MAX_NOTES}
              placeholder="Escreva os fatos que precisam aparecer: lugares, gestos, objetos, frases ditas…"
            />
          </Field>
        </div>

        <div className={styles.actions}>
          <Button type="button" onClick={generate} disabled={!ready || busy} loading={busy}>
            Gerar sugestão
          </Button>
          <a className={styles.link} href="/lab/book">
            Abrir o laboratório do livro
          </a>
        </div>

        {message ? (
          <Alert tone={message.tone} className={styles.message}>
            {message.text}
          </Alert>
        ) : null}
      </section>

      {result ? (
        <section className={styles.result} aria-labelledby="writing-result">
          <div className={styles.resultHead}>
            <div>
              <p className={styles.resultEyebrow}>Sugestão para revisar</p>
              <h2 id="writing-result" className={styles.resultTitle}>
                {WRITING_KIND_LABEL[result.suggestion.kind]} ·{' '}
                {WRITING_TONE_LABEL[result.suggestion.tone]}
              </h2>
            </div>
            <div className={styles.badges}>
              <Badge tone="accent">IA assistida</Badge>
              <Badge tone="neutral">{result.suggestion.provider}</Badge>
              <Badge tone="neutral">{result.suggestion.model}</Badge>
            </div>
          </div>

          <p className={styles.suggestion}>{result.suggestion.text}</p>

          <dl className={styles.meta}>
            <div>
              <dt>tokens de entrada</dt>
              <dd>{result.suggestion.usage.inputTokens}</dd>
            </div>
            <div>
              <dt>tokens de saída</dt>
              <dd>{result.suggestion.usage.outputTokens}</dd>
            </div>
            <div>
              <dt>custo</dt>
              <dd>
                {result.suggestion.usage.costMicros === 0
                  ? 'zero'
                  : `${result.suggestion.usage.costMicros} µ`}
              </dd>
            </div>
            <div>
              <dt>cota</dt>
              <dd>
                {result.quota.used}/{result.quota.limit}
              </dd>
            </div>
          </dl>

          <p className={styles.quota}>
            A cota renova em {quotaDate(result.quota.resetsAt)}. O hash do contexto é{' '}
            <code>{result.suggestion.contextHash}</code>; as notas não são gravadas na auditoria.
          </p>

          <div className={styles.actions}>
            <Button type="button" onClick={saveAsLetter} loading={saving} disabled={saving}>
              Salvar como carta
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(result.suggestion.text);
                setMessage({ tone: 'info', text: 'Texto copiado para a área de transferência.' });
              }}
            >
              Copiar texto
            </Button>
            {savedLetterId ? <span className={styles.saved}>carta {savedLetterId}</span> : null}
          </div>

          <Alert tone="warning" className={styles.review}>
            Revise o texto antes de publicar. A marcação <code>aiAssisted</code> fica registrada na
            carta, e você continua responsável pelo que assinar.
          </Alert>
        </section>
      ) : (
        <p className={styles.empty}>
          Informe álbum, token e notas para gerar uma sugestão. O provedor padrão é local e
          determinístico; OpenAI, Anthropic e Ollama podem ser habilitados por variável de ambiente.
        </p>
      )}

      <footer className={styles.footer}>
        <p>
          Serviço em <code>src/server/services/writing-service.ts</code>; provedores em{' '}
          <code>src/server/writing/provider.ts</code>. A cota é diária por álbum, o contexto é
          hasheado e cada geração registra provedor, modelo, tokens e custo em <code>LlmUsage</code>
          .
        </p>
      </footer>
    </ThemeScope>
  );
}
