import { authenticateEdit } from '../auth';
import { AppError, TooManyRequestsError } from '../errors';
import type { WritingRequestInput } from '../schemas';
import type { Store } from '../store';
import { buildWritingPrompt } from '../writing/prompt';
import { LlmProviderError, type LlmCompletion, type LlmProvider } from '../writing/provider';
import type { WritingKind, WritingLength, WritingTone } from '../writing/types';

export interface WritingServiceDeps {
  store: Store;
  secret: string;
  provider: LlmProvider;
  dailyLimit: number;
  now?: () => Date;
}

export interface WritingSuggestion {
  text: string;
  kind: WritingKind;
  tone: WritingTone;
  length: WritingLength;
  aiAssisted: true;
  provider: string;
  model: string;
  contextHash: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    costMicros: number;
  };
  createdAt: string;
}

export interface WritingQuota {
  limit: number;
  used: number;
  remaining: number;
  resetsAt: string;
}

export interface WritingResult {
  suggestion: WritingSuggestion;
  quota: WritingQuota;
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function nextUtcDay(date: Date): Date {
  return new Date(startOfUtcDay(date).getTime() + 24 * 60 * 60 * 1000);
}

function mapProviderError(error: unknown): AppError {
  if (error instanceof LlmProviderError) {
    if (error.code === 'not_configured') {
      return new AppError(
        503,
        'llm_not_configured',
        'A escrita assistida não está configurada neste ambiente.',
      );
    }

    if (error.code === 'timeout') {
      return new AppError(504, 'llm_timeout', 'A IA demorou demais. Tente de novo.');
    }

    if (error.code === 'invalid_response') {
      return new AppError(502, 'llm_invalid_output', 'A IA devolveu uma resposta inválida.');
    }
  }

  return new AppError(502, 'llm_failed', 'Não foi possível falar com a IA agora.');
}

/** Remove cercas de código, aspas externas e espaços sobrando. */
export function normalizeSuggestion(value: string, maxChars: number): string {
  let text = value
    .replace(/\r\n?/g, '\n')
    .replace(/^```[a-z]*\s*\n?/i, '')
    .replace(/\n?```$/i, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith('“') && text.endsWith('”'))
  ) {
    text = text.slice(1, -1).trim();
  }

  if (text.length <= maxChars) return text;

  const cut = text.slice(0, maxChars);
  const boundary = Math.max(
    cut.lastIndexOf('. '),
    cut.lastIndexOf('! '),
    cut.lastIndexOf('? '),
    cut.lastIndexOf('\n'),
  );

  if (boundary > maxChars * 0.45) return cut.slice(0, boundary + 1).trim();

  const word = cut.lastIndexOf(' ');
  return `${(word > 0 ? cut.slice(0, word) : cut).trimEnd()}…`;
}

/**
 * Gera uma sugestão de escrita a partir das notas do criador. Não salva carta:
 * a revisão é obrigatória e o aceite acontece no fluxo normal de conteúdo.
 */
export class WritingService {
  private readonly store: Store;
  private readonly secret: string;
  private readonly provider: LlmProvider;
  private readonly dailyLimit: number;
  private readonly now: () => Date;

  constructor(deps: WritingServiceDeps) {
    this.store = deps.store;
    this.secret = deps.secret;
    this.provider = deps.provider;
    this.dailyLimit = deps.dailyLimit;
    this.now = deps.now ?? (() => new Date());
  }

  async generate(
    albumId: string,
    token: string | null,
    input: WritingRequestInput,
  ): Promise<WritingResult> {
    const album = await authenticateEdit(this.store, albumId, token, this.secret);
    const now = this.now();
    const since = startOfUtcDay(now);
    const used = await this.store.countLlmUsageSince(album.id, since);

    if (used >= this.dailyLimit) {
      const retryAfterSeconds = Math.max(1, (nextUtcDay(now).getTime() - now.getTime()) / 1000);
      throw new TooManyRequestsError(
        retryAfterSeconds,
        'quota_exceeded',
        'Limite diário de sugestões atingido. Escreva sem IA ou tente amanhã.',
      );
    }

    const context = {
      kind: input.kind,
      tone: input.tone,
      length: input.length,
      notes: input.notes,
      recipient: input.recipient?.trim() || undefined,
      signature: input.signature?.trim() || undefined,
      albumTitle: album.title ?? undefined,
    };
    const prompt = buildWritingPrompt(context);

    let completion: LlmCompletion;
    try {
      completion = await this.provider.complete({
        system: prompt.system,
        user: prompt.user,
        context,
        maxOutputChars: prompt.maxOutputChars,
      });
    } catch (error) {
      throw mapProviderError(error);
    }

    const text = normalizeSuggestion(completion.text, prompt.maxOutputChars);
    if (!text) {
      throw new AppError(502, 'llm_invalid_output', 'A IA não devolveu um texto utilizável.');
    }

    await this.store.createLlmUsage({
      albumId: album.id,
      provider: completion.provider,
      model: completion.model,
      inputTokens: completion.inputTokens,
      outputTokens: completion.outputTokens,
      costMicros: completion.costMicros,
      contextHash: prompt.contextHash,
      createdAt: now,
    });

    await this.store.appendAudit({
      actorType: 'CREATOR',
      albumId: album.id,
      action: 'writing.generate',
      entityType: 'Album',
      entityId: album.id,
      metadata: {
        provider: completion.provider,
        model: completion.model,
        kind: context.kind,
        tone: context.tone,
        length: context.length,
        contextHash: prompt.contextHash,
        inputTokens: completion.inputTokens,
        outputTokens: completion.outputTokens,
        costMicros: completion.costMicros,
      },
    });

    const nextUsed = used + 1;

    return {
      suggestion: {
        text,
        kind: context.kind,
        tone: context.tone,
        length: context.length,
        aiAssisted: true,
        provider: completion.provider,
        model: completion.model,
        contextHash: prompt.contextHash,
        usage: {
          inputTokens: completion.inputTokens,
          outputTokens: completion.outputTokens,
          costMicros: completion.costMicros,
        },
        createdAt: now.toISOString(),
      },
      quota: {
        limit: this.dailyLimit,
        used: nextUsed,
        remaining: Math.max(0, this.dailyLimit - nextUsed),
        resetsAt: nextUtcDay(now).toISOString(),
      },
    };
  }
}
