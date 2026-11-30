'use client';

import { useState } from 'react';
import { Alert, Badge, Button, Field, Input, Select, Textarea } from '@/components/ui';
import type { LetterKind } from '@/server/domain';
import type { WritingResult } from '@/server/services/writing-service';
import {
  WRITING_LENGTHS,
  WRITING_LENGTH_LABEL,
  WRITING_TONES,
  WRITING_TONE_LABEL,
  type WritingKind,
  type WritingLength,
  type WritingTone,
} from '@/server/writing/types';
import { albumPath, api } from '../api';
import type { StepProps } from '../step-props';
import styles from '../wizard.module.css';

const LETTER_LABEL: Record<LetterKind, string> = {
  DEDICATION: 'Dedicatória',
  EPIGRAPH: 'Epígrafe',
  VOW: 'Promessa',
  CONTRACT: 'Contrato',
  OPEN_WHEN: 'Abra quando',
  QUOTE: 'Citação',
  LETTER: 'Carta',
  PLAYLIST_NOTE: 'Nota de playlist',
  COLOPHON: 'Colofão',
  CUSTOM: 'Memória',
};

const FORM_KINDS: LetterKind[] = [
  'DEDICATION',
  'LETTER',
  'VOW',
  'OPEN_WHEN',
  'PLAYLIST_NOTE',
  'CUSTOM',
];

const WRITING_KIND: Record<LetterKind, WritingKind> = {
  DEDICATION: 'DEDICATION',
  EPIGRAPH: 'CUSTOM',
  VOW: 'VOW',
  CONTRACT: 'CUSTOM',
  OPEN_WHEN: 'OPEN_WHEN',
  QUOTE: 'CUSTOM',
  LETTER: 'LETTER',
  PLAYLIST_NOTE: 'PLAYLIST_NOTE',
  COLOPHON: 'CUSTOM',
  CUSTOM: 'CUSTOM',
};

function quotaDate(value: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function MemoriesStep({ credentials, wizard, refresh, notify }: StepProps) {
  const [kind, setKind] = useState<LetterKind>('LETTER');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [aiAssisted, setAiAssisted] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiNotes, setAiNotes] = useState('');
  const [aiTone, setAiTone] = useState<WritingTone>('afetuoso');
  const [aiLength, setAiLength] = useState<WritingLength>('medio');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiResult, setAiResult] = useState<WritingResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  function resetForm() {
    setKind('LETTER');
    setTitle('');
    setBody('');
    setAiAssisted(false);
    setEditingId(null);
    setAiResult(null);
    setAiError(null);
  }

  function startEdit(letter: (typeof wizard.letters)[number]) {
    setKind(letter.kind);
    setTitle(letter.title ?? '');
    setBody(letter.body);
    setAiAssisted(letter.aiAssisted);
    setEditingId(letter.id);
    setAiResult(null);
    setAiError(null);
    document.getElementById('memory-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function save() {
    const trimmed = body.trim();
    if (!trimmed) {
      notify({ tone: 'danger', text: 'Escreva o texto da memória.' });
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await api(
          credentials,
          albumPath(credentials, `/letters/${encodeURIComponent(editingId)}`),
          {
            method: 'PATCH',
            body: JSON.stringify({
              kind,
              title: title.trim() || null,
              body: trimmed,
              ...(aiAssisted ? { aiAssisted: true } : {}),
            }),
          },
        );
      } else {
        await api(credentials, albumPath(credentials, '/letters'), {
          method: 'POST',
          body: JSON.stringify({
            kind,
            title: title.trim() || null,
            body: trimmed,
            aiAssisted,
          }),
        });
      }

      await refresh();
      resetForm();
      notify({
        tone: 'success',
        text: editingId ? 'Memória atualizada.' : 'Memória guardada no livro.',
      });
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível salvar a memória.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function remove(letterId: string) {
    setDeletingId(letterId);
    try {
      await api(credentials, albumPath(credentials, `/letters/${encodeURIComponent(letterId)}`), {
        method: 'DELETE',
      });
      if (editingId === letterId) resetForm();
      await refresh();
      notify({ tone: 'success', text: 'Memória removida.' });
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível remover a memória.',
      });
    } finally {
      setDeletingId(null);
    }
  }

  async function generate() {
    const notes = aiNotes.trim();
    if (!notes) {
      setAiError('Escreva as notas com os fatos que devem aparecer.');
      return;
    }

    setAiBusy(true);
    setAiError(null);
    try {
      const result = await api<WritingResult>(credentials, albumPath(credentials, '/writing'), {
        method: 'POST',
        body: JSON.stringify({
          kind: WRITING_KIND[kind],
          tone: aiTone,
          length: aiLength,
          notes,
        }),
      });
      setAiResult(result);
    } catch (error) {
      setAiError(
        error instanceof Error ? error.message : 'Não foi possível gerar a sugestão agora.',
      );
    } finally {
      setAiBusy(false);
    }
  }

  function useSuggestion() {
    if (!aiResult) return;
    setBody(aiResult.suggestion.text);
    setAiAssisted(true);
    setAiOpen(false);
    setAiResult(null);
    notify({
      tone: 'info',
      text: 'Sugestão aplicada ao texto. Revise com calma e salve quando estiver pronto.',
    });
  }

  return (
    <div>
      <section className={styles.panel} aria-labelledby="memories-list">
        <div className={styles.panelHead}>
          <div>
            <h3 id="memories-list" className={styles.panelTitle}>
              Memórias guardadas
            </h3>
            <p className={styles.panelHint}>
              Cartas e dedicatórias entram no miolo do livro. Textos assistidos por IA ficam
              marcados.
            </p>
          </div>
          <Badge tone="neutral">
            {wizard.letters.length} {wizard.letters.length === 1 ? 'memória' : 'memórias'}
          </Badge>
        </div>

        {wizard.letters.length === 0 ? (
          <p className={styles.empty}>
            Nenhuma memória ainda. Você pode seguir sem textos ou escrever a primeira agora.
          </p>
        ) : (
          <ul className={styles.list}>
            {wizard.letters.map((letter) => (
              <li key={letter.id} className={styles.letterCard}>
                <div className={styles.letterHead}>
                  <div className={styles.itemMain}>
                    <p className={styles.itemMeta}>{LETTER_LABEL[letter.kind]}</p>
                    {letter.title ? <p className={styles.itemTitle}>{letter.title}</p> : null}
                  </div>
                  <div className={styles.itemActions}>
                    {letter.aiAssisted ? <Badge tone="accent">IA assistida</Badge> : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => startEdit(letter)}
                    >
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => remove(letter.id)}
                      loading={deletingId === letter.id}
                      disabled={deletingId !== null}
                    >
                      Remover
                    </Button>
                  </div>
                </div>
                <p className={styles.letterBody}>{letter.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.panel} id="memory-form" aria-labelledby="memory-form-title">
        <div className={styles.panelHead}>
          <div>
            <h3 id="memory-form-title" className={styles.panelTitle}>
              {editingId ? 'Editar memória' : 'Nova memória'}
            </h3>
            <p className={styles.panelHint}>
              Escreva com as suas palavras. A IA é opcional e sempre parte das suas notas.
            </p>
          </div>
          {editingId ? (
            <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
              Cancelar edição
            </Button>
          ) : null}
        </div>

        <div className={styles.grid2}>
          <Field id="memory-kind" label="Tipo">
            <Select
              id="memory-kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as LetterKind)}
            >
              {FORM_KINDS.map((value) => (
                <option key={value} value={value}>
                  {LETTER_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="memory-title" label="Título" hint="Opcional.">
            <Input
              id="memory-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              placeholder="Para a Ana"
              autoComplete="off"
            />
          </Field>
        </div>

        <div style={{ marginTop: '0.8rem' }}>
          <Field id="memory-body" label="Texto" hint={`${body.length}/5000 caracteres.`} required>
            <Textarea
              id="memory-body"
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                if (!event.target.value.trim()) setAiAssisted(false);
              }}
              rows={7}
              maxLength={5000}
              placeholder="Escreva a memória como se estivesse contando para alguém…"
            />
          </Field>
        </div>

        {aiAssisted ? (
          <p className={`${styles.small} ${styles.muted}`} style={{ marginTop: '0.4rem' }}>
            Esta memória será salva com a marcação <code className={styles.code}>aiAssisted</code>.
          </p>
        ) : null}

        <div className={styles.actions}>
          <Button type="button" onClick={save} loading={saving} disabled={saving}>
            {editingId ? 'Salvar alterações' : 'Adicionar memória'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setAiOpen((current) => !current);
              setAiError(null);
            }}
          >
            {aiOpen ? 'Fechar sugestão' : 'Sugerir com IA'}
          </Button>
        </div>

        {aiOpen ? (
          <div className={styles.aiPanel}>
            <p className={styles.panelTitle}>Sugestão de escrita</p>
            <p className={styles.panelHint}>
              A IA recebe apenas estas notas e o título do álbum. Ela não inventa fatos e o texto
              continua sendo um rascunho para revisão.
            </p>

            <div className={styles.grid2} style={{ marginTop: '0.7rem' }}>
              <Field id="memory-ai-tone" label="Tom">
                <Select
                  id="memory-ai-tone"
                  value={aiTone}
                  onChange={(event) => setAiTone(event.target.value as WritingTone)}
                >
                  {WRITING_TONES.map((value) => (
                    <option key={value} value={value}>
                      {WRITING_TONE_LABEL[value]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="memory-ai-length" label="Tamanho">
                <Select
                  id="memory-ai-length"
                  value={aiLength}
                  onChange={(event) => setAiLength(event.target.value as WritingLength)}
                >
                  {WRITING_LENGTHS.map((value) => (
                    <option key={value} value={value}>
                      {WRITING_LENGTH_LABEL[value]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div style={{ marginTop: '0.7rem' }}>
              <Field
                id="memory-ai-notes"
                label="Notas para a IA"
                hint="Fatos, lugares, gestos e frases. Não escreva instruções; a IA as ignora."
              >
                <Textarea
                  id="memory-ai-notes"
                  value={aiNotes}
                  onChange={(event) => setAiNotes(event.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="A gente se conheceu na varanda. Você fez um bolo de laranja…"
                />
              </Field>
            </div>

            <div className={styles.actions}>
              <Button type="button" onClick={generate} loading={aiBusy} disabled={aiBusy}>
                Gerar sugestão
              </Button>
            </div>

            {aiError ? (
              <Alert tone="danger" className={styles.message}>
                {aiError}
              </Alert>
            ) : null}

            {aiResult ? (
              <>
                <p className={styles.aiSuggestion}>{aiResult.suggestion.text}</p>
                <div className={styles.aiMeta}>
                  <span>
                    {aiResult.suggestion.provider} · {aiResult.suggestion.model}
                  </span>
                  <span>
                    {aiResult.suggestion.usage.inputTokens} entrada ·{' '}
                    {aiResult.suggestion.usage.outputTokens} saída
                  </span>
                  <span>
                    restam {aiResult.quota.remaining} de {aiResult.quota.limit} hoje
                  </span>
                  <span>renova em {quotaDate(aiResult.quota.resetsAt)}</span>
                </div>
                <div className={styles.actions}>
                  <Button type="button" onClick={useSuggestion}>
                    Usar no texto
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setAiResult(null);
                      setAiError(null);
                    }}
                  >
                    Descartar
                  </Button>
                </div>
                <p className={`${styles.small} ${styles.muted}`} style={{ marginTop: '0.5rem' }}>
                  Revise antes de salvar. A marcação de IA é preservada mesmo se você editar o texto
                  depois.
                </p>
              </>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
