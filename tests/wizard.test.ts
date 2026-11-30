import { describe, expect, it } from 'vitest';
import { WizardService } from '@/server/services/wizard-service';
import {
  buildWizardState,
  nextWizardStep,
  previousWizardStep,
  readWizardCompletion,
  WIZARD_STEPS,
  type WizardSnapshot,
} from '@/server/wizard';
import { TEST_SECRET, createTestAlbum, makeHarness, type Harness } from './helpers';

function completeSnapshot(overrides: Partial<WizardSnapshot> = {}): WizardSnapshot {
  return {
    album: {
      title: 'Nosso livro',
      themeKey: 'papel',
      status: 'DRAFT',
      settings: {},
    },
    people: [{ id: 'p1', name: 'Ana', role: 'CREATOR', relation: null, order: 0 }],
    photos: [{ id: 'a1', status: 'READY' }],
    letters: [
      {
        id: 'l1',
        kind: 'LETTER',
        title: null,
        body: 'Uma memória.',
        aiAssisted: false,
        order: 0,
      },
    ],
    tracks: [{ id: 't1' }],
    book: { mode: 'stored', spreads: 3 },
    ...overrides,
  };
}

function serviceFor(harness: Harness, now = new Date('2026-06-01T12:00:00.000Z')): WizardService {
  return new WizardService({
    store: harness.store,
    secret: TEST_SECRET,
    now: () => now,
  });
}

async function addPhoto(
  harness: Harness,
  albumId: string,
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED' = 'READY',
) {
  const asset = await harness.store.createAsset({
    albumId,
    kind: 'IMAGE',
    bucket: 'test',
    storageKey: `photos/${albumId}-${Math.random().toString(16).slice(2)}.jpg`,
    mime: 'image/jpeg',
    bytes: 1200,
  });

  return harness.store.updateAsset(asset.id, {
    status,
    width: status === 'READY' ? 1200 : null,
    height: status === 'READY' ? 800 : null,
    error: status === 'FAILED' ? 'decode_failed' : null,
  });
}

describe('wizard — máquina de estados', () => {
  it('começa bloqueado na história e não conta passos opcionais como pendência', () => {
    const state = buildWizardState(
      completeSnapshot({
        album: { title: null, themeKey: 'papel', status: 'DRAFT', settings: {} },
        people: [],
        photos: [],
        letters: [],
        tracks: [],
        book: { mode: 'none', spreads: 0 },
      }),
    );

    expect(state.currentStep).toBe('story');
    expect(state.canComplete).toBe(false);
    expect(state.progress).toMatchObject({ completed: 0, total: 5, percent: 0 });
    expect(state.blockers.map((entry) => entry.code)).toEqual(
      expect.arrayContaining([
        'missing_title',
        'missing_people',
        'missing_photos',
        'book_not_composed',
      ]),
    );
    expect(state.warnings.map((entry) => entry.code)).toEqual(
      expect.arrayContaining(['no_memories', 'no_music']),
    );
    expect(state.steps.find((step) => step.id === 'memories')?.complete).toBe(true);
    expect(state.steps.find((step) => step.id === 'music')?.complete).toBe(true);
  });

  it('avança quando cada passo obrigatório fica completo', () => {
    const story = buildWizardState(
      completeSnapshot({
        people: [],
        photos: [],
        book: { mode: 'none', spreads: 0 },
      }),
    );
    expect(story.currentStep).toBe('people');
    expect(story.progress.completed).toBe(1);

    const people = buildWizardState(
      completeSnapshot({ photos: [], book: { mode: 'none', spreads: 0 } }),
    );
    expect(people.currentStep).toBe('photos');
    expect(people.progress.completed).toBe(2);

    const photos = buildWizardState(completeSnapshot({ book: { mode: 'none', spreads: 0 } }));
    expect(photos.currentStep).toBe('book');
    expect(photos.progress.completed).toBe(3);

    const book = buildWizardState(completeSnapshot());
    expect(book.currentStep).toBe('review');
    expect(book.canComplete).toBe(true);
    expect(book.progress).toMatchObject({ completed: 5, total: 5, percent: 100 });
    expect(book.blockers).toEqual([]);
  });

  it('trata fotos em processamento e falhas com mensagens diferentes', () => {
    const processing = buildWizardState(
      completeSnapshot({ photos: [{ id: 'a1', status: 'PROCESSING' }] }),
    );
    expect(processing.currentStep).toBe('photos');
    expect(processing.blockers[0]).toMatchObject({
      code: 'photos_processing',
      severity: 'blocker',
      step: 'photos',
    });

    const failed = buildWizardState(
      completeSnapshot({
        photos: [
          { id: 'a1', status: 'READY' },
          { id: 'a2', status: 'FAILED' },
        ],
      }),
    );
    expect(failed.canComplete).toBe(true);
    expect(failed.warnings[0]).toMatchObject({ code: 'photos_failed', step: 'photos' });
  });

  it('mantém avisos sem bloquear e sinaliza álbum publicado', () => {
    const state = buildWizardState(
      completeSnapshot({
        album: {
          title: 'Nosso livro',
          themeKey: 'tema-inexistente',
          status: 'PUBLISHED',
          settings: {},
        },
        letters: [],
        tracks: [],
      }),
    );

    expect(state.canComplete).toBe(true);
    expect(state.warnings.map((entry) => entry.code)).toEqual(
      expect.arrayContaining(['unknown_theme', 'no_memories', 'no_music', 'album_published']),
    );
    expect(state.blockers).toEqual([]);
  });

  it('avisa quando há mais faixas que o limite, sem bloquear', () => {
    const state = buildWizardState(
      completeSnapshot({
        tracks: Array.from({ length: 6 }, (_, index) => ({ id: `t${index}` })),
      }),
    );

    expect(state.canComplete).toBe(true);
    expect(state.warnings.map((entry) => entry.code)).toContain('too_many_tracks');
    expect(state.blockers).toEqual([]);
  });

  it('lê o marcador de conclusão sem confiar no JSON', () => {
    expect(readWizardCompletion({})).toEqual({ completedAt: null, version: null });
    expect(readWizardCompletion({ wizard: 'x' })).toEqual({ completedAt: null, version: null });
    expect(readWizardCompletion({ wizard: { completedAt: 'ontem' } })).toEqual({
      completedAt: null,
      version: null,
    });
    expect(
      readWizardCompletion({
        wizard: { completedAt: '2026-06-01T12:00:00.000Z', version: 2 },
      }),
    ).toEqual({ completedAt: '2026-06-01T12:00:00.000Z', version: 2 });

    const state = buildWizardState(
      completeSnapshot({
        album: {
          title: 'Nosso livro',
          themeKey: 'papel',
          status: 'DRAFT',
          settings: { wizard: { completedAt: '2026-06-01T12:00:00.000Z', version: 1 } },
        },
      }),
    );
    expect(state.completedAt).toBe('2026-06-01T12:00:00.000Z');
  });

  it('navega pelos passos com limites seguros', () => {
    expect(nextWizardStep('story')).toBe('people');
    expect(nextWizardStep('review')).toBeNull();
    expect(previousWizardStep('story')).toBeNull();
    expect(previousWizardStep('review')).toBe('book');
    expect(WIZARD_STEPS).toHaveLength(7);
  });
});

describe('WizardService', () => {
  it('monta a view com pessoas, cartas, contagens e o próximo passo', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness, { title: 'Nosso livro' });
    await harness.content.addPerson(albumId, editToken, { role: 'CREATOR', name: 'Ana' });
    await addPhoto(harness, albumId);
    await harness.content.addLetter(albumId, editToken, {
      kind: 'DEDICATION',
      body: 'Para você.',
      aiAssisted: true,
    });
    await harness.store.createAlbumTrack({
      albumId,
      trackId: 'catalog-1',
      title: 'Canção',
      order: 0,
      startMs: 0,
      endMs: 30_000,
    });
    await harness.store.createSpread({ albumId, layoutId: 'l01', order: 0, data: {} });

    const view = await serviceFor(harness).get(albumId, editToken);

    expect(view.album.title).toBe('Nosso livro');
    expect(view.people).toHaveLength(1);
    expect(view.letters[0]).toMatchObject({ kind: 'DEDICATION', aiAssisted: true });
    expect(view.counts).toMatchObject({
      people: 1,
      photos: { total: 1, ready: 1, processing: 0, failed: 0 },
      letters: 1,
      aiAssistedLetters: 1,
      tracks: 1,
      spreads: 1,
    });
    expect(view.book).toEqual({ mode: 'stored', spreads: 1 });
    expect(view.state.canComplete).toBe(true);
    expect(view.completedAt).toBeNull();
  });

  it('recusa concluir com passos pendentes e devolve os bloqueios', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);

    await expect(serviceFor(harness).complete(albumId, editToken)).rejects.toMatchObject({
      status: 409,
      code: 'wizard_incomplete',
      details: { blockers: expect.any(Array) },
    });
  });

  it('conclui, grava settings e auditoria, e é idempotente', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness, {
      title: 'Nosso livro',
      settings: { custom: 'preservar' },
    });
    await harness.content.addPerson(albumId, editToken, { role: 'CREATOR', name: 'Ana' });
    await addPhoto(harness, albumId);
    await harness.store.createSpread({ albumId, layoutId: 'l01', order: 0, data: {} });

    const service = serviceFor(harness);
    const first = await service.complete(albumId, editToken);

    expect(first.alreadyCompleted).toBe(false);
    expect(first.completedAt).toBe('2026-06-01T12:00:00.000Z');
    expect(first.wizard.completedAt).toBe(first.completedAt);
    expect(first.wizard.state.canComplete).toBe(true);

    const album = await harness.store.findAlbumById(albumId);
    expect(album?.settings).toMatchObject({
      custom: 'preservar',
      wizard: { completedAt: first.completedAt, version: 1 },
    });
    expect(harness.store.audits.find((entry) => entry.action === 'wizard.complete')).toBeTruthy();

    const second = await service.complete(albumId, editToken);
    expect(second.alreadyCompleted).toBe(true);
    expect(second.completedAt).toBe(first.completedAt);
    expect(harness.store.audits.filter((entry) => entry.action === 'wizard.complete')).toHaveLength(
      1,
    );
  });

  it('recusa token inválido antes de ler o acervo', async () => {
    const harness = makeHarness();
    const { albumId } = await createTestAlbum(harness);

    await expect(serviceFor(harness).get(albumId, 'edt_errado')).rejects.toMatchObject({
      status: 404,
    });
    await expect(serviceFor(harness).complete(albumId, null)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('diferencia fotos em processamento de ausência de fotos', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness, { title: 'Nosso livro' });
    await harness.content.addPerson(albumId, editToken, { role: 'CREATOR', name: 'Ana' });
    await addPhoto(harness, albumId, 'PROCESSING');

    const view = await serviceFor(harness).get(albumId, editToken);
    const photos = view.state.steps.find((step) => step.id === 'photos');

    expect(view.counts.photos).toMatchObject({ total: 1, ready: 0, processing: 1 });
    expect(photos?.blockers[0]?.code).toBe('photos_processing');
  });
});
