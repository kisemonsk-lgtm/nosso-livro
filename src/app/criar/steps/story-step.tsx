'use client';

import { useState } from 'react';
import { Button, Field, Input } from '@/components/ui';
import { absoluteEditLink, albumPath, api, editPath } from '../api';
import type { StepProps } from '../step-props';
import { ThemePicker } from '../theme-picker';
import styles from '../wizard.module.css';

export interface StoryStepProps extends StepProps {
  onNext: () => void;
}

export function StoryStep({ credentials, wizard, refresh, notify, onNext }: StoryStepProps) {
  const [title, setTitle] = useState(wizard.album.title ?? '');
  const [themeKey, setThemeKey] = useState(wizard.album.themeKey);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const link = editPath(credentials);

  async function save() {
    const trimmed = title.trim();
    if (!trimmed) {
      notify({ tone: 'danger', text: 'Dê um título ao livro antes de continuar.' });
      return;
    }

    setSaving(true);
    try {
      await api(credentials, albumPath(credentials), {
        method: 'PATCH',
        body: JSON.stringify({ title: trimmed, themeKey }),
      });
      await refresh();
      onNext();
      notify({ tone: 'success', text: 'História salva. O livro já tem nome e clima.' });
    } catch (error) {
      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível salvar a história.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(absoluteEditLink(credentials));
      setCopied(true);
      notify({
        tone: 'success',
        text: 'Link de edição copiado. Guarde-o: ele é a chave deste álbum.',
      });
    } catch {
      notify({
        tone: 'danger',
        text: 'Não foi possível copiar. Selecione o link abaixo e guarde-o.',
      });
    }
  }

  return (
    <div>
      <section className={styles.panel} aria-labelledby="story-identity">
        <div className={styles.panelHead}>
          <div>
            <h3 id="story-identity" className={styles.panelTitle}>
              Identidade
            </h3>
            <p className={styles.panelHint}>
              O título aparece na capa e no link público. O tema muda papel, tinta e tipografia.
            </p>
          </div>
        </div>

        <Field
          id="wizard-title"
          label="Título do livro"
          hint="Até 120 caracteres. Pode ser o nome da história ou uma dedicatória curta."
          required
        >
          <Input
            id="wizard-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            placeholder="Nosso primeiro verão"
            autoComplete="off"
          />
        </Field>

        <div style={{ marginTop: '1rem' }}>
          <ThemePicker value={themeKey} onChange={setThemeKey} />
        </div>

        <div className={styles.actions}>
          <Button type="button" onClick={save} loading={saving} disabled={saving}>
            Salvar e continuar
          </Button>
          <span className={`${styles.small} ${styles.muted}`}>
            Depois você pode mudar o título e o tema.
          </span>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="story-link">
        <div className={styles.panelHead}>
          <div>
            <h3 id="story-link" className={styles.panelTitle}>
              Link de edição
            </h3>
            <p className={styles.panelHint}>
              Este link é a única forma de voltar ao álbum. Ele contém a chave de edição e não
              aparece no histórico do servidor.
            </p>
          </div>
        </div>

        <div className={styles.editLinkBox}>
          <input
            className={styles.editLinkInput}
            value={link}
            readOnly
            aria-label="Link de edição do álbum"
            onFocus={(event) => event.currentTarget.select()}
          />
          <div className={styles.copyRow}>
            <Button type="button" variant="secondary" size="sm" onClick={copyLink}>
              {copied ? 'Copiado' : 'Copiar link'}
            </Button>
            <span className={`${styles.small} ${styles.muted}`}>
              Quem tiver este link pode editar. Guarde em lugar seguro.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
