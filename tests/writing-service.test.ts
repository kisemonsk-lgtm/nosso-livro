import { describe, expect, it } from 'vitest';
import { TooManyRequestsError } from '@/server/errors';
import type { WritingRequestInput } from '@/server/schemas';
import { WritingService } from '@/server/services/writing-service';
import {
  LlmProviderError,
  MockLlmProvider,
  type LlmCompletion,
  type LlmProvider,
} from '@/server/writing/provider';
import { TEST_SECRET, createTestAlbum, makeHarness, type Harness } from './helpers';

function request(overrides: Partial<WritingRequestInput> = {}): WritingRequestInput {
  return {
    kind: 'LETTER',
    tone: 'afetuoso',
    length: 'medio',
    notes: 'A gente se conheceu na varanda. Você fez um bolo de laranja.',
    ...overrides,
  };
}

function serviceFor(
  harness: Harness,
  options: {
    provider?: LlmProvider;
    dailyLimit?: number;
    now?: () => Date;
  } = {},
): WritingService {
  return new WritingService({
    store: harness.store,
    secret: TEST_SECRET,
    provider: options.provider ?? new MockLlmProvider(),
    dailyLimit: options.dailyLimit ?? 5,
    ...(options.now ? { now: options.now } : {}),
  });
}

function failingProvider(error: LlmProviderError): LlmProvider {
  return {
    name: 'fake',
    model: 'fake-1',
    complete: async () => {
      throw error;
    },
  };
}

describe('WritingService — sugestões', () => {
  it('gera dedicatória com destinatário, notas e assinatura', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness, { title: 'Nosso começo' });
    const service = serviceFor(harness, {
      now: () => new Date('2026-01-01T12:00:00.000Z'),
    });

    const result = await service.generate(
      albumId,
      editToken,
      request({
        kind: 'DEDICATION',
        notes: 'A gente se conheceu na varanda. Você fez um bolo de laranja.',
        recipient: 'Ana',
        signature: 'Bê',
      }),
    );

    expect(result.suggestion.text).toContain('Para Ana,');
    expect(result.suggestion.text).toContain('varanda');
    expect(result.suggestion.text).toContain('bolo de laranja');
    expect(result.suggestion.text).toContain('Bê');
    expect(result.suggestion.aiAssisted).toBe(true);
    expect(result.suggestion.provider).toBe('mock');
    expect(result.suggestion.model).toBe('extrativo-v1');
    expect(result.quota).toMatchObject({ limit: 5, used: 1, remaining: 4 });
    expect(result.quota.resetsAt).toBe('2026-01-02T00:00:00.000Z');
  });

  it('respeita o tamanho curto e não acrescenta fatos ausentes', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);
    const service = serviceFor(harness);

    const short = await service.generate(
      albumId,
      editToken,
      request({
        kind: 'CAPTION',
        length: 'curto',
        notes: 'Primeira frase. Segunda frase que não deve aparecer.',
      }),
    );

    expect(short.suggestion.text).toBe('Primeira frase.');
    expect(short.suggestion.text.length).toBeLessThanOrEqual(280);
    expect(short.suggestion.text).not.toContain('Carlos');
  });

  it('mantém o hash estável e não grava as notas na auditoria', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);
    const service = serviceFor(harness);
    const input = request({ notes: 'Segredo da varanda. Nada de nomes.' });

    const first = await service.generate(albumId, editToken, input);
    const second = await service.generate(albumId, editToken, input);

    expect(first.suggestion.contextHash).toBe(second.suggestion.contextHash);
    expect(first.suggestion.contextHash).toMatch(/^[a-f0-9]{32}$/);

    const audit = harness.store.audits.find((entry) => entry.action === 'writing.generate');
    expect(audit?.metadata).toMatchObject({
      provider: 'mock',
      kind: 'LETTER',
      contextHash: first.suggestion.contextHash,
    });
    expect(JSON.stringify(audit?.metadata)).not.toContain('Segredo da varanda');

    const usage = harness.store.llmUsage[0];
    expect(usage?.contextHash).toBe(first.suggestion.contextHash);
    expect(usage?.inputTokens).toBeGreaterThan(0);
    expect(usage?.outputTokens).toBeGreaterThan(0);
    expect(usage?.costMicros).toBe(0);
  });

  it('aplica a cota diária por álbum e renova no dia seguinte', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);
    const dayOne = new Date('2026-05-01T10:00:00.000Z');
    const service = serviceFor(harness, { dailyLimit: 2, now: () => dayOne });

    await service.generate(albumId, editToken, request());
    const second = await service.generate(albumId, editToken, request());
    expect(second.quota).toMatchObject({ used: 2, remaining: 0 });

    await expect(service.generate(albumId, editToken, request())).rejects.toMatchObject({
      status: 429,
      code: 'quota_exceeded',
    });

    const nextDay = serviceFor(harness, {
      dailyLimit: 2,
      now: () => new Date('2026-05-02T00:01:00.000Z'),
    });
    const third = await nextDay.generate(albumId, editToken, request());
    expect(third.quota).toMatchObject({ used: 1, remaining: 1 });
  });

  it('não consome cota quando o provedor falha', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);
    const broken = serviceFor(harness, {
      provider: failingProvider(new LlmProviderError('upstream', 'fora do ar')),
    });

    await expect(broken.generate(albumId, editToken, request())).rejects.toMatchObject({
      status: 502,
      code: 'llm_failed',
    });
    expect(harness.store.llmUsage).toHaveLength(0);

    const working = serviceFor(harness);
    const result = await working.generate(albumId, editToken, request());
    expect(result.quota.used).toBe(1);
  });

  it('traduz timeout, configuração ausente e resposta vazia', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);

    const timeout = serviceFor(harness, {
      provider: failingProvider(new LlmProviderError('timeout', 'demorou')),
    });
    await expect(timeout.generate(albumId, editToken, request())).rejects.toMatchObject({
      status: 504,
      code: 'llm_timeout',
    });

    const unconfigured = serviceFor(harness, {
      provider: failingProvider(new LlmProviderError('not_configured', 'sem chave')),
    });
    await expect(unconfigured.generate(albumId, editToken, request())).rejects.toMatchObject({
      status: 503,
      code: 'llm_not_configured',
    });

    const empty = serviceFor(harness, {
      provider: {
        name: 'empty',
        model: 'empty-1',
        complete: async (): Promise<LlmCompletion> => ({
          text: '   ',
          provider: 'empty',
          model: 'empty-1',
          inputTokens: 1,
          outputTokens: 0,
          costMicros: 0,
        }),
      },
    });
    await expect(empty.generate(albumId, editToken, request())).rejects.toMatchObject({
      status: 502,
      code: 'llm_invalid_output',
    });
    expect(harness.store.llmUsage).toHaveLength(0);
  });

  it('corta texto longo no limite e remove cercas de código', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);
    const long = serviceFor(harness, {
      provider: {
        name: 'long',
        model: 'long-1',
        complete: async (): Promise<LlmCompletion> => ({
          text: `\`\`\`\n${'Frase curta. '.repeat(200)}\n\`\`\``,
          provider: 'long',
          model: 'long-1',
          inputTokens: 2,
          outputTokens: 3,
          costMicros: 4,
        }),
      },
    });

    const result = await long.generate(albumId, editToken, request({ length: 'medio' }));
    expect(result.suggestion.text.length).toBeLessThanOrEqual(900);
    expect(result.suggestion.text.endsWith('.')).toBe(true);
    expect(result.suggestion.text.startsWith('```')).toBe(false);
    expect(result.suggestion.usage).toMatchObject({
      inputTokens: 2,
      outputTokens: 3,
      costMicros: 4,
    });
  });

  it('recusa token inválido antes de chamar o provedor', async () => {
    const harness = makeHarness();
    const { albumId } = await createTestAlbum(harness);
    let called = false;
    const provider: LlmProvider = {
      name: 'spy',
      model: 'spy-1',
      complete: async () => {
        called = true;
        throw new Error('não deveria ser chamado');
      },
    };

    await expect(
      serviceFor(harness, { provider }).generate(albumId, 'edt_errado', request()),
    ).rejects.toMatchObject({ status: 404 });
    expect(called).toBe(false);
  });

  it('aceita o texto como carta marcada com aiAssisted', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);

    const assisted = await harness.content.addLetter(albumId, editToken, {
      kind: 'DEDICATION',
      title: 'Para Ana',
      body: 'Uma dedicatória revisada.',
      aiAssisted: true,
    });
    const plain = await harness.content.addLetter(albumId, editToken, {
      kind: 'CUSTOM',
      body: 'Texto escrito à mão.',
    });

    expect(assisted.aiAssisted).toBe(true);
    expect(plain.aiAssisted).toBe(false);
    const stored = await harness.store.listLetters(albumId);
    expect(stored.find((letter) => letter.id === assisted.id)?.aiAssisted).toBe(true);
  });

  it('informa o retry em segundos ao estourar a cota', async () => {
    const harness = makeHarness();
    const { albumId, editToken } = await createTestAlbum(harness);
    const service = serviceFor(harness, {
      dailyLimit: 1,
      now: () => new Date('2026-05-01T23:59:00.000Z'),
    });

    await service.generate(albumId, editToken, request());
    await expect(service.generate(albumId, editToken, request())).rejects.toBeInstanceOf(
      TooManyRequestsError,
    );

    try {
      await service.generate(albumId, editToken, request());
    } catch (error) {
      expect(error).toBeInstanceOf(TooManyRequestsError);
      expect((error as TooManyRequestsError).retryAfterSeconds).toBe(60);
    }
  });
});
