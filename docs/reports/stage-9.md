# Relatório — Etapa 9 — IA de escrita

**Data:** 2026-11-29
**Status:** concluída no código, nos testes locais, no build e no smoke HTTP.
Provedores externos reais, Postgres/S3 e QA visual continuam pendentes.

## O que funciona

- `POST /api/v1/albums/:id/writing` recebe tipo, tom, tamanho, notas e,
  opcionalmente, destinatário e assinatura. A resposta é uma sugestão revisável,
  nunca uma carta salva automaticamente.
- `WritingService` autentica por `editToken`, aplica cota diária por álbum,
  chama o provedor, normaliza o texto, registra `LlmUsage` e grava auditoria com
  provedor, modelo, tokens, custo e `contextHash` — nunca com as notas.
- O prompt é em pt-BR e proíbe inventar nomes, datas, lugares ou acontecimentos.
  As notas são delimitadas e tratadas como material, não como instruções. O
  limite de caracteres varia por tamanho: 280 (curto), 900 (médio) e 1.800
  (longo); legendas ficam em até 280.
- O provedor padrão é `mock`: local, determinístico e sem rede. Ele organiza as
  notas com conectores de tipo/tom e respeita o limite, sem acrescentar fatos.
- Provedores HTTP: OpenAI (`/chat/completions`), Anthropic (`/v1/messages`) e
  Ollama (`/api/chat`). Todos usam `fetch`, timeout configurável e erros seguros.
  Respostas vazias, JSON inválido, erro HTTP e timeout são traduzidos para
  502/503/504 sem vazar corpo do provedor.
- Custo por geração é calculado com tarifas configuráveis por milhão de tokens
  (`LLM_INPUT_COST_MICROS_PER_MILLION` e `LLM_OUTPUT_COST_MICROS_PER_MILLION`,
  zero por padrão) e persistido em `LlmUsage`.
- Cota: 20 sugestões por álbum por dia UTC (`LLM_DAILY_LIMIT`) e 10 requisições
  por minuto por IP. Ao estourar, a resposta é 429 `quota_exceeded` com
  `Retry-After` até a virada do dia.
- `Letter.aiAssisted` é persistido no Prisma e no store em memória. A criação de
  carta aceita `aiAssisted: true`; sem a marcação, o padrão é `false`.
- `/lab/writing` cobre o fluxo: credenciais, tipo/tom/tamanho, notas, geração,
  leitura de provedor/modelo/tokens/custo/cota, cópia e "Salvar como carta"
  marcada. O aviso de revisão obrigatória aparece junto do texto.
- OpenAPI ganhou a tag `Escrita`, o caminho `/api/v1/albums/{id}/writing` e o
  schema do corpo com `notes`, `kind`, `tone`, `length`, `recipient` e
  `signature`.
- Smoke HTTP no build de produção: `/lab/writing` responde 200;
  `/api/openapi.json` lista o caminho, publica a tag `Escrita` e o campo `notes`.

## Números

| Métrica                       | Resultado             |
| ----------------------------- | --------------------- |
| Testes                        | 244 passed, 2 skipped |
| Arquivos de teste             | 30 passed, 1 skipped  |
| Testes novos                  | 20                    |
| Cobertura de statements/lines | 93,76%                |
| Cobertura de branches         | 81,93%                |
| Cobertura de funções          | 90,77%                |
| `writing-service.ts`          | 96,93% statements     |
| `provider.ts`                 | 92,52% statements     |
| `prompt.ts`                   | 100%                  |
| Rotas no build                | 38                    |

`npm run verify` (lint + typecheck + cobertura + build) passou depois das
últimas correções. Os dois testes pulados são os de integração com Postgres.

## Pendente

| Item                             | Motivo                    | Como validar                                            |
| -------------------------------- | ------------------------- | ------------------------------------------------------- |
| Provedores externos reais        | sem chaves/rede local     | configurar `OPENAI_API_KEY`/`ANTHROPIC_API_KEY` e gerar |
| Ollama real                      | sem serviço local         | subir Ollama e apontar `OLLAMA_URL`                     |
| Postgres/S3/Compose              | sem Docker                | `npm run db:deploy` e fluxo completo no Compose         |
| QA visual e de leitor de tela    | browser desconectado      | navegar por `/lab/writing` no teclado e leitor de tela  |
| Moderação e limites de segurança | Etapa 13                  | bloquear conteúdo perigoso e revisar políticas          |
| Rótulo público de IA no livro    | Etapa 11                  | exibir a marcação na página pública e no export         |
| Streaming e job assíncrono       | decisão da etapa          | transformar a geração síncrona em job com estado        |
| Tarifas reais por modelo         | padrão zero               | configurar custos por milhão e conferir `LlmUsage`      |
| Corrida na cota                  | contagem antes da chamada | teste de concorrência ou reserva atômica                |

## Riscos e decisões

1. **Mock é o padrão.** Ele não chama rede, é determinístico e serve para
   desenvolvimento, testes e ambientes sem chave. A qualidade literária de um
   modelo real só aparece com OpenAI, Anthropic ou Ollama configurado.
2. **Privacidade por minimização.** Fotos e pessoas não são enviadas; só notas,
   destinatário, assinatura e título do álbum. A auditoria guarda o
   `contextHash`, não o texto. Em provedor externo, o texto necessário ainda
   sai do ambiente — a escolha do provedor é uma decisão de privacidade.
3. **Sem SDK.** Os provedores usam `fetch` direto. Isso reduz dependências e
   deixa o contrato auditável, mas não há retry, fallback entre provedores nem
   streaming nesta etapa.
4. **Cota é uma proteção, não uma garantia.** A contagem acontece antes da
   chamada; duas requisições simultâneas podem passar do limite por pouco. O
   rate limit de 10/min reduz a janela. Uma reserva atômica fica para quando
   houver uso real.
5. **Texto é rascunho.** A geração não cria carta. O aceite é explícito no fluxo
   de conteúdo, com `aiAssisted: true`. Editar depois não limpa a marcação:
   preservar a proveniência é mais seguro do que escondê-la.
6. **Custo é configurável.** O padrão zero evita inventar preço de modelo. Tokens
   de entrada e saída são gravados; basta configurar as tarifas por milhão para
   ter custo em micros.
7. **Prompt injection é mitigada, não eliminada.** O sistema manda ignorar
   instruções dentro das notas e não há ferramentas expostas ao modelo. Ainda
   assim, moderação e revisão humana continuam necessárias.
8. **Geração síncrona.** O timeout padrão é 20 s. Para modelos lentos ou muitos
   usuários, o próximo passo é job com estado visível.
9. **Sem migração nova.** `LlmUsage` e `Letter.aiAssisted` já existiam no schema
   e na migração inicial; a etapa só passou a usá-los.

## Próximo passo

Etapa 10 — wizard: fluxo guiado de criação, retomada de rascunho, revisão de
pessoas/spreads/cartas/música/retrospectiva/escrita e validação por passo antes
de publicar.
