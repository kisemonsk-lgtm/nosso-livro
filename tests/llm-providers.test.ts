import { describe, expect, it } from 'vitest';
import type { ServerEnv } from '@/lib/env';
import {
  AnthropicProvider,
  LlmProviderError,
  MockLlmProvider,
  OllamaProvider,
  OpenAiProvider,
  createLlmProvider,
} from '@/server/writing/provider';
import type { WritingContext } from '@/server/writing/types';

const context: WritingContext = {
  kind: 'LETTER',
  tone: 'afetuoso',
  length: 'medio',
  notes: 'Uma memória simples.',
};

function captureFetch(payload: unknown, status = 200) {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetchImpl = (async (
    input: Parameters<typeof fetch>[0],
    init?: Parameters<typeof fetch>[1],
  ) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify(payload), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  return { calls, fetchImpl };
}

function env(overrides: Partial<ServerEnv> = {}): ServerEnv {
  return {
    LLM_PROVIDER: 'mock',
    LLM_MODEL: undefined,
    LLM_BASE_URL: undefined,
    LLM_TIMEOUT_MS: 20_000,
    LLM_DAILY_LIMIT: 20,
    LLM_INPUT_COST_MICROS_PER_MILLION: 0,
    LLM_OUTPUT_COST_MICROS_PER_MILLION: 0,
    OPENAI_API_KEY: undefined,
    ANTHROPIC_API_KEY: undefined,
    OLLAMA_URL: 'http://localhost:11434',
    ...overrides,
  } as ServerEnv;
}

describe('provedores de escrita', () => {
  it('OpenAI envia system/user e lê uso', async () => {
    const { calls, fetchImpl } = captureFetch({
      choices: [{ message: { content: 'Texto da IA.' } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    });
    const provider = new OpenAiProvider({
      apiKey: 'sk-test',
      baseUrl: 'https://api.test/v1/',
      model: 'gpt-test',
      timeoutMs: 1000,
      pricing: { inputMicrosPerMillion: 1_000_000, outputMicrosPerMillion: 2_000_000 },
      fetchImpl,
    });

    const completion = await provider.complete({
      system: 'sistema',
      user: 'usuário',
      context,
      maxOutputChars: 900,
    });

    expect(calls[0]?.url).toBe('https://api.test/v1/chat/completions');
    const headers = new Headers(calls[0]?.init?.headers ?? {});
    expect(headers.get('authorization')).toBe('Bearer sk-test');
    const body = JSON.parse(String(calls[0]?.init?.body)) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.model).toBe('gpt-test');
    expect(body.messages).toEqual([
      { role: 'system', content: 'sistema' },
      { role: 'user', content: 'usuário' },
    ]);
    expect(completion).toMatchObject({
      text: 'Texto da IA.',
      provider: 'openai',
      model: 'gpt-test',
      inputTokens: 10,
      outputTokens: 5,
      costMicros: 20,
    });
  });

  it('Anthropic usa o endpoint de mensagens e headers próprios', async () => {
    const { calls, fetchImpl } = captureFetch({
      content: [{ type: 'text', text: 'Texto A.' }],
      usage: { input_tokens: 12, output_tokens: 8 },
    });
    const provider = new AnthropicProvider({
      apiKey: 'sk-ant',
      baseUrl: 'https://api.anthropic.test',
      model: 'claude-test',
      timeoutMs: 1000,
      pricing: { inputMicrosPerMillion: 1_000_000, outputMicrosPerMillion: 2_000_000 },
      fetchImpl,
    });

    const completion = await provider.complete({
      system: 'sistema',
      user: 'usuário',
      context,
      maxOutputChars: 900,
    });

    expect(calls[0]?.url).toBe('https://api.anthropic.test/v1/messages');
    const headers = new Headers(calls[0]?.init?.headers ?? {});
    expect(headers.get('x-api-key')).toBe('sk-ant');
    expect(headers.get('anthropic-version')).toBe('2023-06-01');
    const body = JSON.parse(String(calls[0]?.init?.body)) as {
      system: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.system).toBe('sistema');
    expect(body.messages).toEqual([{ role: 'user', content: 'usuário' }]);
    expect(completion).toMatchObject({
      text: 'Texto A.',
      provider: 'anthropic',
      model: 'claude-test',
      inputTokens: 12,
      outputTokens: 8,
      costMicros: 28,
    });
  });

  it('Ollama usa /api/chat sem streaming', async () => {
    const { calls, fetchImpl } = captureFetch({
      message: { content: 'Texto O.' },
      prompt_eval_count: 7,
      eval_count: 3,
    });
    const provider = new OllamaProvider({
      apiKey: '',
      baseUrl: 'http://localhost:11434/',
      model: 'llama-test',
      timeoutMs: 1000,
      pricing: { inputMicrosPerMillion: 0, outputMicrosPerMillion: 0 },
      fetchImpl,
    });

    const completion = await provider.complete({
      system: 'sistema',
      user: 'usuário',
      context,
      maxOutputChars: 900,
    });

    expect(calls[0]?.url).toBe('http://localhost:11434/api/chat');
    const body = JSON.parse(String(calls[0]?.init?.body)) as {
      stream: boolean;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.stream).toBe(false);
    expect(body.messages[0]).toEqual({ role: 'system', content: 'sistema' });
    expect(completion).toMatchObject({
      text: 'Texto O.',
      provider: 'ollama',
      model: 'llama-test',
      inputTokens: 7,
      outputTokens: 3,
      costMicros: 0,
    });
  });

  it('mock é determinístico e usa só as notas', async () => {
    const provider = new MockLlmProvider();
    const request = {
      system: 'sistema',
      user: 'usuário',
      context,
      maxOutputChars: 900,
    };

    const first = await provider.complete(request);
    const second = await provider.complete(request);

    expect(first.text).toBe(second.text);
    expect(first.text).toContain('Uma memória simples.');
    expect(first.provider).toBe('mock');
    expect(first.costMicros).toBe(0);
  });

  it('cria o provedor a partir do ambiente e exige chave', async () => {
    expect(createLlmProvider(env())).toBeInstanceOf(MockLlmProvider);

    const openai = createLlmProvider(env({ LLM_PROVIDER: 'openai' }));
    await expect(
      openai.complete({ system: 's', user: 'u', context, maxOutputChars: 900 }),
    ).rejects.toMatchObject({ code: 'not_configured' });

    const anthropic = createLlmProvider(env({ LLM_PROVIDER: 'anthropic' }));
    await expect(
      anthropic.complete({ system: 's', user: 'u', context, maxOutputChars: 900 }),
    ).rejects.toMatchObject({ code: 'not_configured' });

    const ollama = createLlmProvider(env({ LLM_PROVIDER: 'ollama' }));
    expect(ollama).toBeInstanceOf(OllamaProvider);
  });

  it('traduz erro HTTP, JSON inválido e timeout', async () => {
    const upstream = new OpenAiProvider({
      apiKey: 'sk',
      baseUrl: 'https://api.test/v1',
      model: 'gpt',
      timeoutMs: 1000,
      pricing: { inputMicrosPerMillion: 0, outputMicrosPerMillion: 0 },
      fetchImpl: captureFetch({ error: 'x' }, 500).fetchImpl,
    });
    await expect(
      upstream.complete({ system: 's', user: 'u', context, maxOutputChars: 900 }),
    ).rejects.toMatchObject({ code: 'upstream' });

    const invalid = new OpenAiProvider({
      apiKey: 'sk',
      baseUrl: 'https://api.test/v1',
      model: 'gpt',
      timeoutMs: 1000,
      pricing: { inputMicrosPerMillion: 0, outputMicrosPerMillion: 0 },
      fetchImpl: (async () => new Response('não é json', { status: 200 })) as typeof fetch,
    });
    await expect(
      invalid.complete({ system: 's', user: 'u', context, maxOutputChars: 900 }),
    ).rejects.toMatchObject({ code: 'invalid_response' });

    const hangingFetch = (async (
      _input: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1],
    ) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      })) as typeof fetch;

    const timeout = new OpenAiProvider({
      apiKey: 'sk',
      baseUrl: 'https://api.test/v1',
      model: 'gpt',
      timeoutMs: 5,
      pricing: { inputMicrosPerMillion: 0, outputMicrosPerMillion: 0 },
      fetchImpl: hangingFetch,
    });
    await expect(
      timeout.complete({ system: 's', user: 'u', context, maxOutputChars: 900 }),
    ).rejects.toBeInstanceOf(LlmProviderError);
  });

  it('rejeita resposta vazia do provedor', async () => {
    const provider = new OpenAiProvider({
      apiKey: 'sk',
      baseUrl: 'https://api.test/v1',
      model: 'gpt',
      timeoutMs: 1000,
      pricing: { inputMicrosPerMillion: 0, outputMicrosPerMillion: 0 },
      fetchImpl: captureFetch({ choices: [{ message: { content: '  ' } }] }).fetchImpl,
    });

    await expect(
      provider.complete({ system: 's', user: 'u', context, maxOutputChars: 900 }),
    ).rejects.toMatchObject({ code: 'invalid_response' });
  });
});
