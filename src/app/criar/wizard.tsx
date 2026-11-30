'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Spinner, ThemeScope } from '@/components/ui';
import type { WizardView } from '@/server/services/wizard-service';
import {
  nextWizardStep,
  previousWizardStep,
  WIZARD_STEP_META,
  type WizardStep,
} from '@/server/wizard';
import {
  ApiError,
  absoluteEditLink,
  api,
  clearLocationHash,
  clearStoredCredentials,
  editPath,
  hashCredentialsFromLocation,
  parseEditLink,
  readStoredCredentials,
  storeCredentials,
  wizardPath,
  type Credentials,
  type UiMessage,
  type WizardResponse,
} from './api';
import { StartScreen } from './start-screen';
import { BookStep } from './steps/book-step';
import { MemoriesStep } from './steps/memories-step';
import { MusicStep } from './steps/music-step';
import { PeopleStep } from './steps/people-step';
import { PhotosStep } from './steps/photos-step';
import { ReviewStep } from './steps/review-step';
import { StoryStep } from './steps/story-step';
import styles from './wizard.module.css';

type Screen = 'boot' | 'start' | 'wizard' | 'error';

function formatDate(value: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function CreateWizard() {
  const [screen, setScreen] = useState<Screen>('boot');
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [wizard, setWizard] = useState<WizardView | null>(null);
  const [step, setStep] = useState<WizardStep>('story');
  const [message, setMessage] = useState<UiMessage | null>(null);
  const [errorText, setErrorText] = useState('');
  const [startTitle, setStartTitle] = useState('');
  const [startTheme, setStartTheme] = useState('papel');
  const [startBusy, setStartBusy] = useState(false);
  const [resumeLink, setResumeLink] = useState('');
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const loadedKeyRef = useRef<string | null>(null);

  const notify = useCallback((next: UiMessage | null) => {
    setMessage(next);
  }, []);

  const loadWizard = useCallback(async (creds: Credentials) => {
    setScreen('boot');
    setErrorText('');

    try {
      const data = await api<WizardResponse>(creds, wizardPath(creds));
      const key = `${creds.albumId}:${creds.editToken}`;
      const firstLoad = loadedKeyRef.current !== key;
      loadedKeyRef.current = key;
      setWizard(data.wizard);
      if (firstLoad) setStep(data.wizard.state.currentStep);
      setScreen('wizard');
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        clearStoredCredentials();
        setCredentials(null);
        setWizard(null);
        setErrorText(
          'Este link não existe, expirou ou foi apagado. Confira o link ou comece um novo livro.',
        );
      } else {
        setErrorText(
          error instanceof Error ? error.message : 'Não foi possível abrir o wizard agora.',
        );
      }
      setScreen('error');
    }
  }, []);

  useEffect(() => {
    const fromHash = hashCredentialsFromLocation();
    if (fromHash) {
      storeCredentials(fromHash);
      clearLocationHash();
      setCredentials(fromHash);
      return;
    }

    const stored = readStoredCredentials();
    if (stored) {
      setCredentials(stored);
      return;
    }

    setScreen('start');
  }, []);

  useEffect(() => {
    if (!credentials) return;
    void loadWizard(credentials);
  }, [credentials, loadWizard]);

  useEffect(() => {
    if (screen !== 'wizard') return;
    headingRef.current?.focus();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [step, screen]);

  const refresh = useCallback(async () => {
    if (!credentials) return;

    try {
      const data = await api<WizardResponse>(credentials, wizardPath(credentials));
      setWizard(data.wizard);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        clearStoredCredentials();
        setCredentials(null);
        setWizard(null);
        setErrorText('O link de edição não é mais válido.');
        setScreen('error');
        return;
      }

      notify({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível atualizar o wizard.',
      });
    }
  }, [credentials, notify]);

  async function createAlbum() {
    const title = startTitle.trim();
    if (!title) {
      setMessage({ tone: 'danger', text: 'Dê um título ao livro para começar.' });
      return;
    }

    setStartBusy(true);
    setMessage(null);
    try {
      try {
        await fetch('/api/v1/draft', { cache: 'no-store' });
      } catch {
        // O rascunho por cookie é opcional; o álbum é a fonte de verdade.
      }

      const data = await api<{ album: { id: string }; editToken: string }>(null, '/api/v1/albums', {
        method: 'POST',
        body: JSON.stringify({ title, themeKey: startTheme }),
      });

      const creds = { albumId: data.album.id, editToken: data.editToken };
      storeCredentials(creds);
      setMessage({
        tone: 'success',
        text: 'Álbum criado. Copie o link de edição na primeira etapa: ele é a chave do livro.',
      });
      setCredentials(creds);
    } catch (error) {
      setMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Não foi possível criar o álbum.',
      });
    } finally {
      setStartBusy(false);
    }
  }

  function resume() {
    const parsed = parseEditLink(resumeLink);
    if (!parsed) {
      setResumeError('Cole um link de edição válido, no formato /criar#editar=albumId.editToken.');
      return;
    }

    setResumeError(null);
    setMessage(null);
    storeCredentials(parsed);
    setCredentials(parsed);
  }

  function goToStep(next: WizardStep) {
    setStep(next);
    setMessage(null);
  }

  function goNext() {
    if (!wizard) return;
    const current = wizard.state.steps.find((entry) => entry.id === step);
    const blocker = current?.blockers[0];
    if (blocker) {
      notify({ tone: 'danger', text: blocker.message });
      return;
    }

    const next = nextWizardStep(step);
    if (next) goToStep(next);
  }

  function goBack() {
    const previous = previousWizardStep(step);
    if (previous) goToStep(previous);
  }

  async function copyLink() {
    if (!credentials) return;
    try {
      await navigator.clipboard.writeText(absoluteEditLink(credentials));
      setCopied(true);
      notify({ tone: 'success', text: 'Link de edição copiado.' });
    } catch {
      notify({
        tone: 'danger',
        text: 'Não foi possível copiar. Use o campo de link na primeira etapa.',
      });
    }
  }

  async function complete() {
    if (!credentials) return;
    setCompleting(true);

    try {
      const result = await api<{
        completedAt: string;
        alreadyCompleted: boolean;
        wizard: WizardView;
      }>(credentials, wizardPath(credentials, '/complete'), { method: 'POST' });

      setWizard(result.wizard);
      notify({
        tone: 'success',
        text: result.alreadyCompleted
          ? `A criação já estava concluída em ${formatDate(result.completedAt)}. Nada foi alterado.`
          : `Criação concluída em ${formatDate(result.completedAt)}. O álbum continua em rascunho até a publicação.`,
      });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'wizard_incomplete') {
        notify({
          tone: 'danger',
          text: 'Ainda há passos pendentes. Revise os bloqueios antes de concluir.',
        });
        await refresh();
      } else {
        notify({
          tone: 'danger',
          text: error instanceof Error ? error.message : 'Não foi possível concluir a criação.',
        });
      }
    } finally {
      setCompleting(false);
    }
  }

  function exit() {
    if (
      !window.confirm(
        'Sair deste álbum? Você precisará do link de edição para voltar. O link já foi copiado?',
      )
    ) {
      return;
    }

    clearStoredCredentials();
    setCredentials(null);
    setWizard(null);
    setMessage(null);
    setScreen('start');
  }

  if (screen === 'boot') {
    return (
      <ThemeScope theme="papel" className={styles.loading}>
        <Spinner label="Abrindo o wizard…" />
        <p className={styles.loadingText}>Lendo o acervo e montando os próximos passos</p>
      </ThemeScope>
    );
  }

  if (screen === 'error') {
    return (
      <ThemeScope theme="papel" className={styles.errorPage}>
        <div className={styles.errorCard}>
          <p className={styles.eyebrow}>Criação guiada</p>
          <h1 className={styles.errorTitle}>Não foi possível abrir o livro</h1>
          <p className={styles.errorText}>{errorText}</p>
          <div className={styles.actions}>
            {credentials ? (
              <Button type="button" onClick={() => void loadWizard(credentials)}>
                Tentar de novo
              </Button>
            ) : null}
            <Button
              type="button"
              variant={credentials ? 'secondary' : 'primary'}
              onClick={() => {
                clearStoredCredentials();
                setCredentials(null);
                setWizard(null);
                setErrorText('');
                setScreen('start');
              }}
            >
              Começar de novo
            </Button>
          </div>
        </div>
      </ThemeScope>
    );
  }

  if (screen === 'start' || !credentials || !wizard) {
    return (
      <StartScreen
        title={startTitle}
        theme={startTheme}
        busy={startBusy}
        message={message}
        resumeLink={resumeLink}
        resumeError={resumeError}
        onTitle={setStartTitle}
        onTheme={setStartTheme}
        onCreate={createAlbum}
        onResumeLink={(value) => {
          setResumeLink(value);
          setResumeError(null);
        }}
        onResume={resume}
      />
    );
  }

  const currentStep =
    wizard.state.steps.find((entry) => entry.id === step) ?? wizard.state.steps[0];
  const nextStep = nextWizardStep(step);
  const nextMeta = nextStep ? WIZARD_STEP_META[nextStep] : null;
  const currentIndex = (currentStep?.index ?? 0) + 1;
  const totalSteps = wizard.state.steps.length;

  return (
    <ThemeScope theme="papel" className={styles.app}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <p className={styles.brandMark}>
            Nosso <em>Livro</em>
          </p>
          <p className={styles.brandCaption}>Criação guiada</p>
        </div>

        <div className={styles.progress}>
          <div
            className={styles.progressTrack}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={wizard.state.progress.percent}
            aria-label="Progresso da criação"
          >
            <div
              className={styles.progressBar}
              style={{ width: `${wizard.state.progress.percent}%` }}
            />
          </div>
          <p className={styles.progressText}>
            {wizard.state.progress.completed} de {wizard.state.progress.total} etapas obrigatórias
          </p>
        </div>

        <nav aria-label="Passos do wizard">
          <ol className={styles.steps}>
            {wizard.state.steps.map((entry) => {
              const stateLabel = entry.complete
                ? entry.meta.optional
                  ? 'opcional'
                  : 'ok'
                : entry.blockers.length > 0
                  ? 'pendente'
                  : 'aviso';

              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    className={[
                      styles.stepButton,
                      entry.id === step ? styles.stepButtonCurrent : '',
                      entry.complete ? styles.stepButtonComplete : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-current={entry.id === step ? 'step' : undefined}
                    onClick={() => goToStep(entry.id)}
                  >
                    <span className={styles.stepIndex} aria-hidden="true">
                      {entry.complete ? '✓' : entry.index + 1}
                    </span>
                    <span className={styles.stepLabel}>
                      {entry.meta.title}
                      {entry.meta.optional ? (
                        <span className={styles.stepOptional}>opcional</span>
                      ) : null}
                    </span>
                    <span
                      className={[styles.stepState, entry.complete ? styles.stepStateDone : '']
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {stateLabel}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className={styles.sidebarFooter}>
          <p className={styles.sidebarNote}>
            Link de edição: <code className={styles.code}>{editPath(credentials)}</code>
          </p>
          <Button type="button" variant="secondary" size="sm" onClick={copyLink}>
            {copied ? 'Link copiado' : 'Copiar link'}
          </Button>
          <button type="button" className={styles.textButton} onClick={exit}>
            Sair deste álbum
          </button>
        </div>
      </aside>

      <main className={styles.main}>
        <div className={styles.mainInner}>
          <header className={styles.topbar}>
            <div>
              <p className={styles.eyebrow}>
                Criação guiada · passo {currentIndex} de {totalSteps}
              </p>
              <h1 className={styles.title}>
                {wizard.album.title ?? (
                  <>
                    Seu novo <em>livro</em>
                  </>
                )}
              </h1>
            </div>
            <div className={styles.topbarActions}>
              <Badge tone={wizard.album.status === 'PUBLISHED' ? 'success' : 'neutral'}>
                {wizard.album.status === 'PUBLISHED' ? 'publicado' : 'rascunho'}
              </Badge>
              <Button type="button" variant="ghost" size="sm" onClick={copyLink}>
                {copied ? 'Copiado' : 'Copiar link'}
              </Button>
            </div>
          </header>

          <div className={styles.stepHead}>
            <h2 className={styles.stepTitle} tabIndex={-1} ref={headingRef}>
              {currentStep?.meta.title}
            </h2>
            <p className={styles.stepDescription}>
              {currentStep?.meta.description}
              {currentStep?.meta.optional ? ' Este passo é opcional.' : ''}
            </p>
          </div>

          {message ? (
            <Alert tone={message.tone} className={styles.message}>
              {message.text}
            </Alert>
          ) : null}

          <div className={styles.content}>
            {step === 'story' ? (
              <StoryStep
                credentials={credentials}
                wizard={wizard}
                refresh={refresh}
                notify={notify}
                onNext={() => goToStep(nextWizardStep('story') ?? 'review')}
              />
            ) : null}
            {step === 'people' ? (
              <PeopleStep
                credentials={credentials}
                wizard={wizard}
                refresh={refresh}
                notify={notify}
              />
            ) : null}
            {step === 'photos' ? (
              <PhotosStep
                credentials={credentials}
                wizard={wizard}
                refresh={refresh}
                notify={notify}
              />
            ) : null}
            {step === 'memories' ? (
              <MemoriesStep
                credentials={credentials}
                wizard={wizard}
                refresh={refresh}
                notify={notify}
              />
            ) : null}
            {step === 'music' ? (
              <MusicStep
                credentials={credentials}
                wizard={wizard}
                refresh={refresh}
                notify={notify}
              />
            ) : null}
            {step === 'book' ? (
              <BookStep
                credentials={credentials}
                wizard={wizard}
                refresh={refresh}
                notify={notify}
              />
            ) : null}
            {step === 'review' ? (
              <ReviewStep
                credentials={credentials}
                wizard={wizard}
                refresh={refresh}
                notify={notify}
                onGoTo={goToStep}
                onComplete={complete}
                completing={completing}
              />
            ) : null}
          </div>

          {step !== 'story' && step !== 'review' ? (
            <footer className={styles.footer}>
              <Button type="button" variant="secondary" onClick={goBack}>
                Voltar
              </Button>
              <div className={styles.footerActions}>
                {currentStep && currentStep.blockers.length > 0 ? (
                  <span className={`${styles.small} ${styles.muted}`}>
                    {currentStep.blockers[0]?.message}
                  </span>
                ) : null}
                <Button
                  type="button"
                  onClick={goNext}
                  disabled={Boolean(currentStep && currentStep.blockers.length > 0)}
                >
                  {nextMeta ? `Continuar para ${nextMeta.title.toLowerCase()}` : 'Continuar'}
                </Button>
              </div>
            </footer>
          ) : null}
        </div>
      </main>
    </ThemeScope>
  );
}
