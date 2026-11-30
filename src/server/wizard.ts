import { THEME_KEYS } from '@/design/tokens';
import type { AlbumStatus, AssetStatus, JsonObject, LetterKind, PersonRole } from './domain';

export const WIZARD_STEPS = [
  'story',
  'people',
  'photos',
  'memories',
  'music',
  'book',
  'review',
] as const;

export type WizardStep = (typeof WIZARD_STEPS)[number];

export type WizardIssueSeverity = 'blocker' | 'warning';

export interface WizardIssue {
  code: string;
  message: string;
  step: WizardStep;
  severity: WizardIssueSeverity;
}

export interface WizardStepMeta {
  title: string;
  short: string;
  description: string;
  action: string;
  optional: boolean;
}

export const WIZARD_STEP_META: Record<WizardStep, WizardStepMeta> = {
  story: {
    title: 'História',
    short: 'História',
    description: 'Dê um nome ao livro e escolha o clima das páginas.',
    action: 'Salvar história',
    optional: false,
  },
  people: {
    title: 'Pessoas',
    short: 'Pessoas',
    description: 'Quem faz parte desta história? Comece por você e por quem vai receber.',
    action: 'Adicionar pessoa',
    optional: false,
  },
  photos: {
    title: 'Fotos',
    short: 'Fotos',
    description: 'Envie as imagens que vão abrir o livro e preencher as páginas.',
    action: 'Enviar fotos',
    optional: false,
  },
  memories: {
    title: 'Memórias',
    short: 'Memórias',
    description: 'Cartas, dedicatórias e textos que guardam o que as fotos não dizem.',
    action: 'Adicionar memória',
    optional: true,
  },
  music: {
    title: 'Música',
    short: 'Música',
    description: 'Escolha uma trilha curta para embalar a leitura.',
    action: 'Escolher música',
    optional: true,
  },
  book: {
    title: 'Livro',
    short: 'Livro',
    description: 'Componha os spreads e confira como a história ficou.',
    action: 'Compor livro',
    optional: false,
  },
  review: {
    title: 'Revisão',
    short: 'Revisão',
    description: 'Confira tudo com calma antes de concluir a criação.',
    action: 'Concluir criação',
    optional: false,
  },
};

export interface WizardPhotoSnapshot {
  id: string;
  status: AssetStatus;
}

export interface WizardLetterSnapshot {
  id: string;
  kind: LetterKind;
  title: string | null;
  body: string;
  aiAssisted: boolean;
  order: number;
}

export interface WizardPersonSnapshot {
  id: string;
  name: string;
  role: PersonRole;
  relation: string | null;
  order: number;
}

export interface WizardBookSnapshot {
  mode: 'none' | 'stored';
  spreads: number;
}

export interface WizardSnapshot {
  album: {
    title: string | null;
    themeKey: string;
    status: AlbumStatus;
    settings: JsonObject;
  };
  people: WizardPersonSnapshot[];
  photos: WizardPhotoSnapshot[];
  letters: WizardLetterSnapshot[];
  tracks: Array<{ id: string }>;
  book: WizardBookSnapshot;
}

export interface WizardStepView {
  id: WizardStep;
  index: number;
  meta: WizardStepMeta;
  complete: boolean;
  blockers: WizardIssue[];
  warnings: WizardIssue[];
}

export interface WizardProgress {
  completed: number;
  total: number;
  percent: number;
}

export interface WizardState {
  steps: WizardStepView[];
  currentStep: WizardStep;
  progress: WizardProgress;
  canComplete: boolean;
  blockers: WizardIssue[];
  warnings: WizardIssue[];
  nextStep: WizardStep | null;
  previousStep: WizardStep | null;
  completedAt: string | null;
}

export interface WizardCompletionSettings {
  completedAt: string | null;
  version: number | null;
}

const MAX_TRACKS = 5;

function issue(
  severity: WizardIssueSeverity,
  code: string,
  step: WizardStep,
  message: string,
): WizardIssue {
  return { code, message, step, severity };
}

function uniqueIssues(issues: WizardIssue[]): WizardIssue[] {
  const seen = new Set<string>();
  return issues.filter((entry) => {
    const key = `${entry.step}:${entry.code}:${entry.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Lê o marcador de conclusão do wizard em `album.settings` sem confiar no
 * formato: settings é JSON livre e pode ter sido editado por outra versão.
 */
export function readWizardCompletion(settings: JsonObject): WizardCompletionSettings {
  const raw = settings.wizard;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { completedAt: null, version: null };
  }

  const value = raw as JsonObject;
  const completedAt =
    typeof value.completedAt === 'string' && Number.isFinite(Date.parse(value.completedAt))
      ? value.completedAt
      : null;
  const version =
    typeof value.version === 'number' && Number.isInteger(value.version) && value.version > 0
      ? value.version
      : null;

  return { completedAt, version };
}

export function wizardStepIndex(step: WizardStep): number {
  return WIZARD_STEPS.indexOf(step);
}

export function nextWizardStep(step: WizardStep): WizardStep | null {
  return WIZARD_STEPS[wizardStepIndex(step) + 1] ?? null;
}

export function previousWizardStep(step: WizardStep): WizardStep | null {
  const index = wizardStepIndex(step);
  return index > 0 ? (WIZARD_STEPS[index - 1] ?? null) : null;
}

/**
 * Constrói o estado do wizard a partir do acervo. É puro e determinístico:
 * nenhuma chamada de rede, banco ou storage. Bloqueios impedem o avanço;
 * avisos apenas orientam.
 */
export function buildWizardState(snapshot: WizardSnapshot): WizardState {
  const title = snapshot.album.title?.trim() ?? '';
  const themeKey = snapshot.album.themeKey.trim();
  const photosReady = snapshot.photos.filter((photo) => photo.status === 'READY').length;
  const photosProcessing = snapshot.photos.filter(
    (photo) => photo.status === 'PENDING' || photo.status === 'PROCESSING',
  ).length;
  const photosFailed = snapshot.photos.filter((photo) => photo.status === 'FAILED').length;
  const completion = readWizardCompletion(snapshot.album.settings);

  const storyBlockers: WizardIssue[] = [];
  const storyWarnings: WizardIssue[] = [];

  if (!title) {
    storyBlockers.push(
      issue('blocker', 'missing_title', 'story', 'Dê um título ao livro para começar.'),
    );
  }

  if (!(THEME_KEYS as readonly string[]).includes(themeKey)) {
    storyWarnings.push(
      issue(
        'warning',
        'unknown_theme',
        'story',
        'O tema salvo não existe no design system; o livro usará o tema padrão.',
      ),
    );
  }

  const peopleBlockers: WizardIssue[] =
    snapshot.people.length === 0
      ? [
          issue(
            'blocker',
            'missing_people',
            'people',
            'Adicione pelo menos uma pessoa para dar rosto à história.',
          ),
        ]
      : [];
  const peopleWarnings: WizardIssue[] = [];

  const photoBlockers: WizardIssue[] = [];
  const photoWarnings: WizardIssue[] = [];

  if (photosReady === 0) {
    photoBlockers.push(
      issue(
        'blocker',
        photosProcessing > 0 ? 'photos_processing' : 'missing_photos',
        'photos',
        photosProcessing > 0
          ? 'As fotos ainda estão sendo processadas. Aguarde ficarem prontas.'
          : 'Envie pelo menos uma foto para abrir o livro.',
      ),
    );
  }

  if (photosFailed > 0) {
    photoWarnings.push(
      issue(
        'warning',
        'photos_failed',
        'photos',
        `${photosFailed} foto(s) falharam no processamento. Tente reenviar ou remova do roteiro.`,
      ),
    );
  }

  const memoryWarnings: WizardIssue[] =
    snapshot.letters.length === 0
      ? [
          issue(
            'warning',
            'no_memories',
            'memories',
            'Sem cartas ou dedicatórias, o livro será só de imagens. Você pode adicionar depois.',
          ),
        ]
      : [];

  const musicBlockers: WizardIssue[] = [];
  const musicWarnings: WizardIssue[] = [];

  if (snapshot.tracks.length === 0) {
    musicWarnings.push(
      issue('warning', 'no_music', 'music', 'A trilha é opcional. O livro funciona em silêncio.'),
    );
  }

  if (snapshot.tracks.length > MAX_TRACKS) {
    musicWarnings.push(
      issue(
        'warning',
        'too_many_tracks',
        'music',
        `O livro usa no máximo ${MAX_TRACKS} faixas. Remova as extras antes de compor.`,
      ),
    );
  }

  const bookBlockers: WizardIssue[] =
    snapshot.book.mode !== 'stored' || snapshot.book.spreads === 0
      ? [
          issue(
            'blocker',
            'book_not_composed',
            'book',
            'Componha o livro para gerar os spreads antes de concluir.',
          ),
        ]
      : [];
  const bookWarnings: WizardIssue[] = [];

  const reviewWarnings: WizardIssue[] = [];
  if (snapshot.album.status === 'PUBLISHED') {
    reviewWarnings.push(
      issue(
        'warning',
        'album_published',
        'review',
        'Este álbum já está publicado. Alterações feitas agora só aparecem no link após nova publicação.',
      ),
    );
  }

  const previousBlockers = uniqueIssues([
    ...storyBlockers,
    ...peopleBlockers,
    ...photoBlockers,
    ...musicBlockers,
    ...bookBlockers,
  ]);
  const previousWarnings = uniqueIssues([
    ...storyWarnings,
    ...peopleWarnings,
    ...photoWarnings,
    ...memoryWarnings,
    ...musicWarnings,
    ...bookWarnings,
  ]);

  const reviewBlockers = previousBlockers;
  const allWarnings = uniqueIssues([...previousWarnings, ...reviewWarnings]);

  const steps: WizardStepView[] = WIZARD_STEPS.map((id, index) => {
    const blockers =
      id === 'story'
        ? storyBlockers
        : id === 'people'
          ? peopleBlockers
          : id === 'photos'
            ? photoBlockers
            : id === 'memories'
              ? []
              : id === 'music'
                ? musicBlockers
                : id === 'book'
                  ? bookBlockers
                  : reviewBlockers;
    const warnings =
      id === 'story'
        ? storyWarnings
        : id === 'people'
          ? peopleWarnings
          : id === 'photos'
            ? photoWarnings
            : id === 'memories'
              ? memoryWarnings
              : id === 'music'
                ? musicWarnings
                : id === 'book'
                  ? bookWarnings
                  : uniqueIssues([...previousWarnings, ...reviewWarnings]);

    return {
      id,
      index,
      meta: WIZARD_STEP_META[id],
      complete: blockers.length === 0,
      blockers,
      warnings,
    };
  });

  const completed = steps.filter((step) => !step.meta.optional && step.complete).length;
  const requiredTotal = steps.filter((step) => !step.meta.optional).length;
  const firstIncomplete = steps.find((step) => !step.meta.optional && !step.complete);
  const currentStep = firstIncomplete?.id ?? 'review';
  const canComplete = previousBlockers.length === 0;

  return {
    steps,
    currentStep,
    progress: {
      completed,
      total: requiredTotal,
      percent: Math.round((completed / requiredTotal) * 100),
    },
    canComplete,
    blockers: uniqueIssues([...previousBlockers, ...reviewBlockers]),
    warnings: allWarnings,
    nextStep: nextWizardStep(currentStep),
    previousStep: previousWizardStep(currentStep),
    completedAt: completion.completedAt,
  };
}

export interface WizardCounts {
  people: number;
  photos: {
    total: number;
    ready: number;
    processing: number;
    failed: number;
  };
  letters: number;
  aiAssistedLetters: number;
  tracks: number;
  spreads: number;
}

export function wizardCounts(snapshot: WizardSnapshot): WizardCounts {
  return {
    people: snapshot.people.length,
    photos: {
      total: snapshot.photos.length,
      ready: snapshot.photos.filter((photo) => photo.status === 'READY').length,
      processing: snapshot.photos.filter(
        (photo) => photo.status === 'PENDING' || photo.status === 'PROCESSING',
      ).length,
      failed: snapshot.photos.filter((photo) => photo.status === 'FAILED').length,
    },
    letters: snapshot.letters.length,
    aiAssistedLetters: snapshot.letters.filter((letter) => letter.aiAssisted).length,
    tracks: snapshot.tracks.length,
    spreads: snapshot.book.spreads,
  };
}
