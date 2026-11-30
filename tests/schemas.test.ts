import { describe, expect, it } from 'vitest';
import {
  albumCreateSchema,
  albumTrackAddSchema,
  albumTrackUpdateSchema,
  albumUpdateSchema,
  bookComposeSchema,
  draftPutSchema,
  letterCreateSchema,
  musicReorderSchema,
  personCreateSchema,
  spreadCreateSchema,
  writingRequestSchema,
} from '@/server/schemas';

describe('schemas', () => {
  it('aplica defaults do álbum', () => {
    const parsed = albumCreateSchema.parse({});

    expect(parsed.locale).toBe('pt-BR');
    expect(parsed.themeKey).toBe('papel');
  });

  it('rejeita campos desconhecidos', () => {
    const result = albumCreateSchema.safeParse({ title: 'X', evil: true });
    expect(result.success).toBe(false);
  });

  it('rejeita tema com caractere inválido', () => {
    expect(albumCreateSchema.safeParse({ themeKey: 'papel!' }).success).toBe(false);
  });

  it('exige pelo menos um campo no update', () => {
    expect(albumUpdateSchema.safeParse({}).success).toBe(false);
    expect(albumUpdateSchema.safeParse({ title: 'Novo' }).success).toBe(true);
  });

  it('limita o tamanho de settings', () => {
    const big = { blob: 'x'.repeat(33 * 1024) };
    expect(albumCreateSchema.safeParse({ settings: big }).success).toBe(false);
  });

  it('valida pessoa e papel', () => {
    expect(personCreateSchema.safeParse({ name: 'Ana' }).success).toBe(true);
    expect(personCreateSchema.safeParse({ name: 'Ana', role: 'CHEFE' }).success).toBe(false);
    expect(personCreateSchema.safeParse({ name: '' }).success).toBe(false);
  });

  it('valida spread e limite de data', () => {
    expect(spreadCreateSchema.safeParse({ layoutId: 'fullbleed' }).success).toBe(true);
    expect(spreadCreateSchema.safeParse({ layoutId: 'full bleed' }).success).toBe(false);

    const big = { photo: 'x'.repeat(65 * 1024) };
    expect(spreadCreateSchema.safeParse({ layoutId: 'cover', data: big }).success).toBe(false);
  });

  it('valida carta', () => {
    expect(letterCreateSchema.safeParse({ body: 'Oi' }).success).toBe(true);
    expect(letterCreateSchema.safeParse({ body: '' }).success).toBe(false);
    expect(letterCreateSchema.safeParse({ body: 'x'.repeat(5001) }).success).toBe(false);
  });

  it('valida a composição do livro', () => {
    const parsed = bookComposeSchema.parse({});
    expect(parsed.replace).toBe(false);
    expect(parsed.retrospective).toBe(false);
    expect(bookComposeSchema.safeParse({ seed: 'ana' }).success).toBe(true);
    expect(bookComposeSchema.safeParse({ retrospective: true }).success).toBe(true);
    expect(bookComposeSchema.safeParse({ maxSpreads: 0 }).success).toBe(false);
    expect(bookComposeSchema.safeParse({ seed: 'x'.repeat(65) }).success).toBe(false);
    expect(bookComposeSchema.safeParse({ extra: true }).success).toBe(false);
  });

  it('valida pedido de escrita assistida', () => {
    const parsed = writingRequestSchema.parse({ notes: 'Uma memória.' });
    expect(parsed).toMatchObject({
      kind: 'LETTER',
      tone: 'afetuoso',
      length: 'medio',
      notes: 'Uma memória.',
    });
    expect(writingRequestSchema.safeParse({ notes: '' }).success).toBe(false);
    expect(writingRequestSchema.safeParse({ notes: 'x'.repeat(2001) }).success).toBe(false);
    expect(writingRequestSchema.safeParse({ notes: 'ok', kind: 'POEMA' }).success).toBe(false);
    expect(writingRequestSchema.safeParse({ notes: 'ok', tone: 'formal' }).success).toBe(false);
    expect(writingRequestSchema.safeParse({ notes: 'ok', extra: true }).success).toBe(false);
    expect(writingRequestSchema.safeParse({ notes: 'ok', recipient: 'x'.repeat(81) }).success).toBe(
      false,
    );
  });

  it('valida a seleção de música', () => {
    const parsed = albumTrackAddSchema.parse({ trackId: 't1' });
    expect(parsed.startMs).toBe(0);
    expect(parsed.gainDb).toBe(0);
    expect(parsed.fadeInMs).toBe(1200);

    expect(albumTrackAddSchema.safeParse({}).success).toBe(false);
    expect(albumTrackAddSchema.safeParse({ trackId: 't1', assetId: 'a1' }).success).toBe(false);
    expect(
      albumTrackAddSchema.safeParse({ trackId: 't1', startMs: 0, endMs: 30_001 }).success,
    ).toBe(false);

    expect(
      albumTrackAddSchema.safeParse({
        assetId: 'a1',
        title: 'Voz',
        rightsConfirmed: true,
      }).success,
    ).toBe(true);
    expect(albumTrackAddSchema.safeParse({ assetId: 'a1', title: 'Voz' }).success).toBe(false);

    expect(albumTrackUpdateSchema.safeParse({}).success).toBe(false);
    expect(albumTrackUpdateSchema.safeParse({ gainDb: -3 }).success).toBe(true);
    expect(albumTrackUpdateSchema.safeParse({ startMs: -1 }).success).toBe(false);
    expect(musicReorderSchema.safeParse({ ids: ['a', 'b'] }).success).toBe(true);
    expect(musicReorderSchema.safeParse({ ids: [] }).success).toBe(false);
  });

  it('valida revisão do rascunho', () => {
    expect(draftPutSchema.safeParse({ payload: {}, revision: 0 }).success).toBe(true);
    expect(draftPutSchema.safeParse({ payload: {}, revision: -1 }).success).toBe(false);
    expect(draftPutSchema.safeParse({ payload: {} }).success).toBe(false);
  });
});
