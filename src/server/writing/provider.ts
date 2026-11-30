import type { ServerEnv } from '@/lib/env';
import { estimateTokens, normalizeNotes } from './prompt';
import type { WritingContext } from './types';

export type LlmErrorCode = 'not_configured' | 'timeout' | 'upstream' | 'invalid_response';

export class LlmProviderError extends Error {
  readonly code: LlmErrorCode;

  constructor(code: LlmErrorCode, message: string) {
    super(message);
    this.name = 'LlmProviderError';
    this.code = code;
  }
}

export interface LlmRequest {
  system: string;
  user: string;
  context: WritingContext;
  maxOutputChars: number;
}

export interface LlmCompletion {
  text: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
}

export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  complete(request: LlmRequest): Promise<LlmCompletion>;
}

export interface LlmPricing {
  inputMicrosPerMillion: number;
  outputMicrosPerMillion: number;
}

export interface LlmFactoryOptions {
  fetchImpl?: typeof fetch;
}

const DEFAULT_TIMEOUT_MS = 20_000;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function readString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === 'string' ? value : null;
}

function readNumber(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function costMicros(inputTokens: number, outputTokens: number, pricing: LlmPricing): number {
  const total =
    inputTokens * pricing.inputMicrosPerMillion + outputTokens * pricing.outputMicrosPerMillion;
  return Math.max(0, Math.round(total / 1_000_000));
}

async function postJson(options: {
  url: string;
  headers: Record<string, string>;
  body: unknown;
  timeoutMs: number;
  fetchImpl: typeof fetch;
}): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);

  try {
    const response = await options.fetchImpl(options.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...options.headers },
      body: JSON.stringify(options.body),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new LlmProviderError('upstream', `O provedor respondeu ${response.status}.`);
    }

    try {
      return await response.json();
    } catch {
      throw new LlmProviderError('invalid_response', 'O provedor devolveu uma resposta inválida.');
    }
  } catch (error) {
    if (error instanceof LlmProviderError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new LlmProviderError('timeout', 'O provedor demorou demais para responder.');
    }
    throw new LlmProviderError('upstream', 'Falha ao falar com o provedor.');
  } finally {
    clearTimeout(timer);
  }
}

const CLOSING: Record<WritingContext['tone'], string> = {
  afetuoso: 'Com todo o meu carinho.',
  saudade: 'Com saudade e com amor.',
  engracado: 'Com carinho e um pouco de bagunça.',
  poetico: 'Com o coração aberto.',
  direto: 'Com carinho.',
};

function sentences(value: string): string[] {
  return normalizeNotes(value)
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function fit(value: string, max: number): string {
  const clean = value.trim();
  if (clean.length <= max) return clean;

  const cut = clean.slice(0, max);
  const boundary = Math.max(
    cut.lastIndexOf('. '),
    cut.lastIndexOf('! '),
    cut.lastIndexOf('? '),
    cut.lastIndexOf('\n'),
  );

  if (boundary > max * 0.45) return cut.slice(0, boundary + 1).trim();

  const word = cut.lastIndexOf(' ');
  return `${(word > 0 ? cut.slice(0, word) : cut).trimEnd()}…`;
}

function mockText(context: WritingContext, maxOutputChars: number): string {
  const all = sentences(context.notes);
  const count =
    context.length === 'curto'
      ? 1
      : context.length === 'medio'
        ? Math.min(3, all.length)
        : all.length;
  const body = all.slice(0, Math.max(1, count)).join(' ');
  const recipient = context.recipient?.trim();
  const signature = context.signature?.trim();
  const closing = CLOSING[context.tone];
  let text = body;

  switch (context.kind) {
    case 'DEDICATION':
      text = `${recipient ? `Para ${recipient},` : 'Para você,'}\n\n${body}\n\n${closing}${
        signature ? `\n\n${signature}` : ''
      }`;
      break;
    case 'LETTER':
      text = `${recipient ? `Oi, ${recipient}.` : 'Oi,'}\n\n${body}\n\n${closing}${
        signature ? `\n${signature}` : ''
      }`;
      break;
    case 'VOW':
      text = `Prometo, todos os dias:\n\n${body}${signature ? `\n\n${signature}` : ''}`;
      break;
    case 'OPEN_WHEN':
      text = `Abra quando precisar lembrar disto:\n\n${body}${signature ? `\n\n${signature}` : ''}`;
      break;
    case 'PLAYLIST_NOTE':
      text = `Esta música guarda um pedaço da nossa história.\n\n${body}${
        signature ? `\n\n${signature}` : ''
      }`;
      break;
    case 'CAPTION':
      text = body;
      break;
    case 'CUSTOM':
      text = `${body}\n\n${closing}${signature ? `\n\n${signature}` : ''}`;
      break;
  }

  const limit = context.kind === 'CAPTION' ? Math.min(maxOutputChars, 280) : maxOutputChars;
  return fit(text, limit);
}

/**
 * Provedor local determinístico. Não chama rede e não inventa fatos: apenas
 * organiza as notas do criador com conectores adequados ao tipo e ao tom.
 */
export class MockLlmProvider implements LlmProvider {
  readonly name = 'mock';
  readonly model = 'extrativo-v1';

  async complete(request: LlmRequest): Promise<LlmCompletion> {
    const text = mockText(request.context, request.maxOutputChars);
    const inputTokens = estimateTokens(`${request.system}\n${request.user}`);
    const outputTokens = estimateTokens(text);

    return {
      text,
      provider: this.name,
      model: this.model,
      inputTokens,
      outputTokens,
      costMicros: 0,
    };
  }
}

interface HttpProviderOptions {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  pricing: LlmPricing;
  fetchImpl: typeof fetch;
}

export class OpenAiProvider implements LlmProvider {
  readonly name = 'openai';
  readonly model: string;
  private readonly options: HttpProviderOptions;

  constructor(options: HttpProviderOptions) {
    this.options = options;
    this.model = options.model;
  }

  async complete(request: LlmRequest): Promise<LlmCompletion> {
    const payload = await postJson({
      url: `${this.options.baseUrl.replace(/\/+$/, '')}/chat/completions`,
      headers: { authorization: `Bearer ${this.options.apiKey}` },
      body: {
        model: this.model,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.user },
        ],
        temperature: 0.7,
        max_tokens: Math.max(64, Math.ceil(request.maxOutputChars / 3)),
      },
      timeoutMs: this.options.timeoutMs,
      fetchImpl: this.options.fetchImpl,
    });

    const root = asRecord(payload);
    const choices = Array.isArray(root.choices) ? root.choices : [];
    const message = asRecord(asRecord(choices[0]).message);
    const text = readString(message, 'content')?.trim() ?? '';
    if (!text) throw new LlmProviderError('invalid_response', 'O provedor devolveu texto vazio.');

    const usage = asRecord(root.usage);
    const inputTokens =
      readNumber(usage, 'prompt_tokens') ?? estimateTokens(`${request.system}\n${request.user}`);
    const outputTokens = readNumber(usage, 'completion_tokens') ?? estimateTokens(text);

    return {
      text,
      provider: this.name,
      model: this.model,
      inputTokens,
      outputTokens,
      costMicros: costMicros(inputTokens, outputTokens, this.options.pricing),
    };
  }
}

export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic';
  readonly model: string;
  private readonly options: HttpProviderOptions;

  constructor(options: HttpProviderOptions) {
    this.options = options;
    this.model = options.model;
  }

  async complete(request: LlmRequest): Promise<LlmCompletion> {
    const payload = await postJson({
      url: `${this.options.baseUrl.replace(/\/+$/, '')}/v1/messages`,
      headers: {
        'x-api-key': this.options.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: {
        model: this.model,
        max_tokens: Math.max(64, Math.ceil(request.maxOutputChars / 3)),
        temperature: 0.7,
        system: request.system,
        messages: [{ role: 'user', content: request.user }],
      },
      timeoutMs: this.options.timeoutMs,
      fetchImpl: this.options.fetchImpl,
    });

    const root = asRecord(payload);
    const content = Array.isArray(root.content) ? root.content : [];
    const text = content
      .map((block) => asRecord(block))
      .filter((block) => block.type === 'text')
      .map((block) => readString(block, 'text') ?? '')
      .join('\n')
      .trim();
    if (!text) throw new LlmProviderError('invalid_response', 'O provedor devolveu texto vazio.');

    const usage = asRecord(root.usage);
    const inputTokens =
      readNumber(usage, 'input_tokens') ?? estimateTokens(`${request.system}\n${request.user}`);
    const outputTokens = readNumber(usage, 'output_tokens') ?? estimateTokens(text);

    return {
      text,
      provider: this.name,
      model: this.model,
      inputTokens,
      outputTokens,
      costMicros: costMicros(inputTokens, outputTokens, this.options.pricing),
    };
  }
}

export class OllamaProvider implements LlmProvider {
  readonly name = 'ollama';
  readonly model: string;
  private readonly options: HttpProviderOptions;

  constructor(options: HttpProviderOptions) {
    this.options = options;
    this.model = options.model;
  }

  async complete(request: LlmRequest): Promise<LlmCompletion> {
    const payload = await postJson({
      url: `${this.options.baseUrl.replace(/\/+$/, '')}/api/chat`,
      headers: {},
      body: {
        model: this.model,
        stream: false,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.user },
        ],
        options: {
          temperature: 0.7,
          num_predict: Math.max(64, Math.ceil(request.maxOutputChars / 3)),
        },
      },
      timeoutMs: this.options.timeoutMs,
      fetchImpl: this.options.fetchImpl,
    });

    const root = asRecord(payload);
    const message = asRecord(root.message);
    const text = readString(message, 'content')?.trim() ?? '';
    if (!text) throw new LlmProviderError('invalid_response', 'O provedor devolveu texto vazio.');

    const inputTokens =
      readNumber(root, 'prompt_eval_count') ?? estimateTokens(`${request.system}\n${request.user}`);
    const outputTokens = readNumber(root, 'eval_count') ?? estimateTokens(text);

    return {
      text,
      provider: this.name,
      model: this.model,
      inputTokens,
      outputTokens,
      costMicros: costMicros(inputTokens, outputTokens, this.options.pricing),
    };
  }
}

class MissingConfigProvider implements LlmProvider {
  readonly name: string;
  readonly model: string;
  private readonly variable: string;

  constructor(name: string, model: string, variable: string) {
    this.name = name;
    this.model = model;
    this.variable = variable;
  }

  async complete(): Promise<LlmCompletion> {
    throw new LlmProviderError(
      'not_configured',
      `O provedor ${this.name} não está configurado (${this.variable}).`,
    );
  }
}

export function createLlmProvider(env: ServerEnv, options: LlmFactoryOptions = {}): LlmProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = env.LLM_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS;
  const pricing: LlmPricing = {
    inputMicrosPerMillion: env.LLM_INPUT_COST_MICROS_PER_MILLION,
    outputMicrosPerMillion: env.LLM_OUTPUT_COST_MICROS_PER_MILLION,
  };
  const configuredModel = env.LLM_MODEL?.trim();

  switch (env.LLM_PROVIDER) {
    case 'openai': {
      const model = configuredModel || 'gpt-4o-mini';
      if (!env.OPENAI_API_KEY) return new MissingConfigProvider('openai', model, 'OPENAI_API_KEY');
      return new OpenAiProvider({
        apiKey: env.OPENAI_API_KEY,
        baseUrl: env.LLM_BASE_URL?.trim() || 'https://api.openai.com/v1',
        model,
        timeoutMs,
        pricing,
        fetchImpl,
      });
    }
    case 'anthropic': {
      const model = configuredModel || 'claude-3-5-haiku-latest';
      if (!env.ANTHROPIC_API_KEY) {
        return new MissingConfigProvider('anthropic', model, 'ANTHROPIC_API_KEY');
      }
      return new AnthropicProvider({
        apiKey: env.ANTHROPIC_API_KEY,
        baseUrl: env.LLM_BASE_URL?.trim() || 'https://api.anthropic.com',
        model,
        timeoutMs,
        pricing,
        fetchImpl,
      });
    }
    case 'ollama': {
      const model = configuredModel || 'llama3.1';
      return new OllamaProvider({
        apiKey: '',
        baseUrl: env.LLM_BASE_URL?.trim() || env.OLLAMA_URL,
        model,
        timeoutMs,
        pricing,
        fetchImpl,
      });
    }
    case 'mock':
    default:
      return new MockLlmProvider();
  }
}
