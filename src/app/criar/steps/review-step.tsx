'use client';

import { Alert, Badge, Button } from '@/components/ui';
import { WIZARD_STEP_META, type WizardStep } from '@/server/wizard';
import { PublicationPanel } from '../publication-panel';
import { ReportsPanel } from '../reports-panel';
import type { StepProps } from '../step-props';
import styles from '../wizard.module.css';

export interface ReviewStepProps extends StepProps {
  onGoTo: (step: WizardStep) => void;
  onComplete: () => void;
  completing: boolean;
}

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

export function ReviewStep({
  credentials,
  wizard,
  refresh,
  notify,
  onGoTo,
  onComplete,
  completing,
}: ReviewStepProps) {
  const blockers = wizard.state.blockers;
  const warnings = wizard.state.warnings;
  const completedAt = wizard.completedAt ?? wizard.state.completedAt;

  return (
    <div>
      <div className={styles.reviewGrid}>
        <section className={styles.reviewCard} aria-labelledby="review-summary">
          <h3 id="review-summary" className={styles.reviewCardTitle}>
            Resumo
          </h3>
          <p className={styles.summary}>
            {wizard.album.title ?? 'Sem título'} reúne {wizard.counts.people}{' '}
            {wizard.counts.people === 1 ? 'pessoa' : 'pessoas'}, {wizard.counts.photos.ready}{' '}
            {wizard.counts.photos.ready === 1 ? 'foto pronta' : 'fotos prontas'},{' '}
            {wizard.counts.letters} {wizard.counts.letters === 1 ? 'memória' : 'memórias'} e{' '}
            {wizard.counts.tracks} {wizard.counts.tracks === 1 ? 'faixa' : 'faixas'}. O livro tem{' '}
            {wizard.counts.spreads} {wizard.counts.spreads === 1 ? 'spread' : 'spreads'}.
          </p>
          {wizard.counts.aiAssistedLetters > 0 ? (
            <p className={`${styles.small} ${styles.muted}`} style={{ marginTop: '0.5rem' }}>
              {wizard.counts.aiAssistedLetters}{' '}
              {wizard.counts.aiAssistedLetters === 1 ? 'memória foi' : 'memórias foram'} escrita
              {wizard.counts.aiAssistedLetters === 1 ? '' : 's'} com assistência de IA e revisada
              {wizard.counts.aiAssistedLetters === 1 ? '' : 's'} por você.
            </p>
          ) : null}
        </section>

        <section className={styles.reviewCard} aria-labelledby="review-checklist">
          <h3 id="review-checklist" className={styles.reviewCardTitle}>
            Passos
          </h3>
          <ul className={styles.checklist}>
            {wizard.state.steps.map((step) => (
              <li key={step.id} className={styles.checkItem}>
                <span className={styles.checkName}>
                  <span
                    className={[styles.checkIcon, step.complete ? styles.checkIconDone : '']
                      .filter(Boolean)
                      .join(' ')}
                    aria-hidden="true"
                  >
                    {step.complete ? '✓' : step.index + 1}
                  </span>
                  <span>
                    {WIZARD_STEP_META[step.id].title}
                    {step.meta.optional ? (
                      <span className={styles.stepOptional}> · opcional</span>
                    ) : null}
                  </span>
                </span>
                {step.id === 'review' ? (
                  <Badge tone={step.complete ? 'success' : 'warning'}>
                    {step.complete ? 'ok' : 'pendente'}
                  </Badge>
                ) : (
                  <button
                    type="button"
                    className={styles.checkAction}
                    onClick={() => onGoTo(step.id)}
                  >
                    revisar
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {blockers.length > 0 ? (
        <Alert tone="warning" title={`${blockers.length} pendência(s) antes de concluir`}>
          <ul className={styles.warnings}>
            {blockers.map((blocker) => (
              <li key={`${blocker.step}:${blocker.code}`} className={styles.warningItem}>
                {blocker.message}{' '}
                <button
                  type="button"
                  className={styles.checkAction}
                  onClick={() => onGoTo(blocker.step)}
                >
                  ir para {WIZARD_STEP_META[blocker.step].short.toLowerCase()}
                </button>
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}

      {warnings.length > 0 ? (
        <section className={styles.panel} aria-labelledby="review-warnings">
          <h3 id="review-warnings" className={styles.panelTitle}>
            Avisos
          </h3>
          <ul className={styles.warnings}>
            {warnings.map((warning) => (
              <li key={`${warning.step}:${warning.code}`} className={styles.warningItem}>
                {warning.message}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={styles.completePanel} aria-labelledby="review-complete">
        {completedAt ? (
          <>
            <h3 id="review-complete" className={styles.completeTitle}>
              Criação concluída
            </h3>
            <p className={styles.completeText}>
              Concluída em {formatDate(completedAt)}. Você ainda pode editar e recompor o livro;
              alterações posteriores não apagam este marco. Publique abaixo para gerar o link e o QR
              Code de leitura.
            </p>
          </>
        ) : (
          <>
            <h3 id="review-complete" className={styles.completeTitle}>
              Tudo pronto?
            </h3>
            <p className={styles.completeText}>
              Concluir registra que a criação terminou. O álbum continua em rascunho: publicar é um
              passo separado, feito logo abaixo, para você revisar tudo antes de compartilhar.
            </p>
            <div className={styles.actions}>
              <Button
                type="button"
                onClick={onComplete}
                loading={completing}
                disabled={!wizard.state.canComplete || completing}
              >
                Concluir criação
              </Button>
              {!wizard.state.canComplete ? (
                <span className={`${styles.small} ${styles.muted}`}>
                  Resolva as pendências acima para liberar a conclusão.
                </span>
              ) : null}
            </div>
          </>
        )}
      </section>

      <PublicationPanel
        credentials={credentials}
        wizard={wizard}
        refresh={refresh}
        notify={notify}
      />

      <ReportsPanel credentials={credentials} notify={notify} refresh={refresh} />
    </div>
  );
}
