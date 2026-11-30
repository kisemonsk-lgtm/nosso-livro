'use client';

import Link from 'next/link';
import { Alert, Button, Field, Input, ThemeScope } from '@/components/ui';
import type { UiMessage } from './api';
import { ThemePicker } from './theme-picker';
import styles from './wizard.module.css';

export interface StartScreenProps {
  title: string;
  theme: string;
  busy: boolean;
  message: UiMessage | null;
  resumeLink: string;
  resumeError: string | null;
  onTitle: (value: string) => void;
  onTheme: (value: string) => void;
  onCreate: () => void;
  onResumeLink: (value: string) => void;
  onResume: () => void;
}

export function StartScreen({
  title,
  theme,
  busy,
  message,
  resumeLink,
  resumeError,
  onTitle,
  onTheme,
  onCreate,
  onResumeLink,
  onResume,
}: StartScreenProps) {
  return (
    <ThemeScope theme="papel" className={styles.startPage}>
      <main className={styles.startInner}>
        <div>
          <p className={styles.startEyebrow}>Criação guiada · sem cadastro</p>
          <h1 className={styles.startTitle}>
            Um livro para <em>guardar</em>.
          </h1>
          <p className={styles.startLede}>
            Fotos, cartas, música e memória em um livro digital que vira link e QR Code. São sete
            passos curtos; você pode parar e voltar pelo link de edição.
          </p>
          <p className={styles.startGuide}>
            Primeira vez? <Link href="/como-funciona">Leia o guia dos sete passos</Link> — leva
            poucos minutos e explica o que bloqueia a conclusão.
          </p>

          <div className={styles.startForm}>
            <Field
              id="start-title"
              label="Como este livro se chama?"
              hint="Você pode mudar depois. Até 120 caracteres."
              required
            >
              <Input
                id="start-title"
                value={title}
                onChange={(event) => onTitle(event.target.value)}
                maxLength={120}
                placeholder="Nosso primeiro verão"
                autoComplete="off"
              />
            </Field>

            <div style={{ marginTop: '1rem' }}>
              <ThemePicker value={theme} onChange={onTheme} />
            </div>

            <div className={styles.actions}>
              <Button type="button" onClick={onCreate} loading={busy} disabled={busy}>
                Criar meu livro
              </Button>
              <span className={`${styles.small} ${styles.muted}`}>
                Nada é publicado sem a sua confirmação.
              </span>
            </div>

            {message ? (
              <Alert tone={message.tone} className={styles.message}>
                {message.text}
              </Alert>
            ) : null}
          </div>
        </div>

        <aside className={styles.startAside} aria-labelledby="start-resume">
          <h2 id="start-resume" className={styles.startAsideTitle}>
            Já tem um link?
          </h2>
          <p className={styles.startNote}>
            Cole o link de edição para retomar um livro neste navegador ou em outro dispositivo. Sem
            ele, não é possível abrir o álbum.
          </p>
          <Field
            id="start-link"
            label="Link de edição"
            hint="Formato /criar#editar=… ou albumId.editToken."
          >
            <Input
              id="start-link"
              value={resumeLink}
              onChange={(event) => onResumeLink(event.target.value)}
              placeholder="/criar#editar=clx… .edt_…"
              autoComplete="off"
            />
          </Field>
          {resumeError ? <Alert tone="danger">{resumeError}</Alert> : null}
          <Button type="button" variant="secondary" onClick={onResume}>
            Abrir álbum
          </Button>

          <div>
            <p className={styles.startAsideTitle}>O que entra</p>
            <p className={styles.startNote}>
              Pessoas, fotos, cartas e dedicatórias, trilha opcional e o livro composto. A escrita
              assistida é opcional e sempre passa por revisão.
            </p>
          </div>

          <p className={styles.startNote}>
            O link de edição é uma chave. Guarde em lugar seguro e não compartilhe com quem não deve
            editar.
          </p>
        </aside>
      </main>
    </ThemeScope>
  );
}
