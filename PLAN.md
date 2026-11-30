# PLAN — Nosso Livro

Plano de execução derivado das 15 etapas. Cada etapa termina verde (lint, tipos,
testes, build) antes da próxima. Nada de stub vazio, `TODO` ou pseudocódigo.

## Estado

| #   | Etapa           | Status               | Observação                                                        |
| --- | --------------- | -------------------- | ----------------------------------------------------------------- |
| 0   | Fundação        | ✅ concluída (local) | Docker e CI escritos; verificação local limitada (sem Docker/git) |
| 1   | Núcleo e tokens | ✅ concluída (local) | 93 testes na etapa; integração com Postgres fica para o CI        |
| 2   | Mídia           | ✅ concluída (local) | 137 testes no total; S3 real fica para o CI                       |
| 3   | Design system   | ✅ concluída (local) | 6 temas, contraste testado, componentes e `/lab/design`           |
| 4   | Layouts (34)    | ✅ concluída (local) | 34 layouts, renderizador único e `/lab/layouts`                   |
| 5   | Auto-composição | ✅ concluída (local) | Seed determinística, sem repetição vizinha e `/lab/compose`       |
| 6   | Engine do álbum | ✅ concluída (local) | Prévia/aplicação, mídia assinada, `/lab/book` e 14 testes         |
| 7   | Música          | ✅ concluída (local) | Catálogo, clipes de 30 s, upload, `l23`/`l24`; 214 testes         |
| 8   | Retrospectiva   | ✅ concluída (local) | Linha do tempo, resumo, `/lab/retrospective`; 224 testes          |
| 9   | IA de escrita   | ✅ concluída (local) | Provedores, cota, `aiAssisted`, `/lab/writing`; 244 testes        |
| 10  | Wizard          | ✅ concluída (local) | Fluxo guiado, retomada por link, `/lab/wizard`; 258 testes        |
| 11  | Publicação      | ✅ concluída (local) | Link, QR, `/a/[token]`, rotação e `/lab/publication`; 264 testes  |
| 12  | Exportações     | ✅ concluída (local) | Impressão/PDF, ZIP e manifesto, `/lab/export`; 271 testes         |
| 13  | Confiança       | ✅ concluída (local) | Denúncia, retenção, headers, auditoria e `/lab/trust`; 293 testes |
| 14  | Lançamento      | ✅ concluída (local) | Landing, guia, deploy de referência e QA final; 297 testes        |

## Etapa 0 — Fundação

**DoD**

- [x] Estrutura Next.js 15 + TypeScript estrito
- [x] ESLint 9 (flat) + Prettier
- [x] Docker Compose: app, postgres, redis, minio, migrador
- [x] Schema Prisma completo + migração inicial + seed
- [x] CI: lint, typecheck, test, build, migração, imagem
- [x] `/health` e `/ready`
- [x] `.env.example` completo
- [x] `README.md` com setup em menos de 10 comandos
- [x] `PLAN.md` + 4 ADRs
- [x] `npm run verify` verde localmente
- [ ] `docker compose up` verificado — **bloqueado**: Docker não instalado nesta máquina
- [ ] CI verde no GitHub — **bloqueado**: repositório ainda não existe (sem git local)

## Decisões assumidas (sem spec mestre)

A spec mestre não foi entregue. O domínio foi derivado das 15 etapas e está
registrado nos ADRs. Pontos que precisam de confirmação antes da Etapa 1:

1. **Sem contas de usuário.** O criador é identificado por `editToken` opaco
   (link secreto) + `DraftToken` em cookie. Não há login, e-mail ou senha.
2. **Rascunho vive no servidor** (`Draft.payload`) com espelho em IndexedDB no
   cliente. O cookie é a chave, nunca o conteúdo.
3. **Um álbum = uma história.** Pessoas são entidades internas (`Person`), não
   usuários. Não há feed, perfil público ou rede social.
4. **Temas são código, não banco.** `themeKey` referencia o design system;
   customizações pontuais vão em `Album.settings`.
5. **Assets pertencem ao álbum**, mas sobrevivem à exclusão lógica até a
   limpeza (cascade real na Etapa 13).
6. **Música é catálogo curado** (`MusicTrack`) + trecho por álbum
   (`AlbumTrack`). Upload de música do criador entra na Etapa 7 como asset de
   áudio com aviso de responsabilidade.

## Restrições do ambiente atual

- Node 26 portátil disponível em `%TEMP%\opencode`; não há Node global no PATH.
- Sem `git` e sem `docker` locais. Os arquivos existem e estão corretos por
  inspeção, mas essas duas verificações ficam para uma máquina com as
  ferramentas.
- Windows/PowerShell: os comandos do README têm variante PowerShell.

## Etapa 1 — Núcleo e tokens

**DoD**

- [x] `editToken` / `publicToken`: 32 bytes, exibidos uma vez, persistidos como
      argon2id + blind index HMAC-SHA256 para busca
- [x] CRUD de álbum, pessoa, spread e carta nas camadas `repositories` /
      `services` / rotas
- [x] `DraftToken` em cookie `httpOnly`, `Secure` em produção, `SameSite=Lax`,
      com revisão otimista
- [x] Rate limit no Redis por IP hasheado + bucket, com fallback em memória
- [x] Anti-enumeração: 404 idêntico para token inválido, expirado, apagado ou
      inexistente; verificação argon2 descartável para igualar o tempo
- [x] Idempotência com `Idempotency-Key` (Redis + fallback)
- [x] OpenAPI 3.1 gerado dos schemas Zod, servido em `/api/openapi.json`
- [x] 93 testes unitários/de serviço verdes; 2 testes de integração escritos e
      **pulados** localmente por falta de Postgres
- [x] Cobertura de `src/server` em 92,17% de statements (adaptadores de
      infraestrutura excluídos; ver `vitest.config.ts`)
- [ ] `criar → editar → publicar → apagar` com HTTP real + Postgres —
      **bloqueado** nesta máquina; coberto por teste de serviço e pelo teste de
      integração do CI
- [ ] Rate limit com Redis real — **bloqueado**; testado com fake e com o
      fallback em memória

**Arquivos-chave**

```text
src/server/
  tokens.ts          argon2id, blind index, dummy verify
  auth.ts            autenticação de edição e leitura pública
  http.ts            erros, cookies, body limit, bearer
  rate-limit.ts      Redis Lua + memória + resiliente
  idempotency.ts     lock NX + replay 24h
  schemas.ts         Zod de entrada
  openapi.ts         documento 3.1
  store.ts           interface de persistência
  store-prisma.ts    adaptador Postgres
  memory-store.ts    adaptador de teste
  services/          album, content, draft
src/app/api/v1/      rotas finas sobre os serviços
```

## Etapa 2 — Mídia

**DoD**

- [x] Presign/commit: URL PUT assinada, asset `PENDING`, HEAD e validação de
      magic bytes no commit e de novo no worker
- [x] Worker Sharp: variantes 320→2560 em AVIF/WebP/JPEG, sem ampliar, com
      blurhash e pHash de 64 bits
- [x] EXIF/GPS/XMP removidos por construção em todas as variantes; teste lê os
      metadados de volta e confirma ausência
- [x] Áudio: AAC 192k + Opus 96k, `loudnorm` em −16 LUFS, waveform de 1000
      buckets em JSON
- [x] Fila em processo com concorrência configurável, deduplicação por id e
      `drain()` para testes/shutdown
- [x] Retry idempotente; commit repetido de asset `READY` não duplica variantes
- [x] Limites por instância: 15 MB imagem, 50 MB áudio, 400 imagens e 20 áudios
      por álbum
- [x] `Asset.status` (`PENDING`/`PROCESSING`/`READY`/`FAILED`) visível em
      `/lab/assets`, com polling até estado terminal
- [x] 43 testes de mídia (137 no total, 2 de integração pulados); cobertura
      global 90,48% de statements / 81,84% de branches
- [x] OpenAPI 3.1 com 18 paths, incluindo presign, commit, retry e listagem
- [x] `outputFileTracingIncludes` garante ffmpeg/ffprobe no build standalone
      (conferido localmente em `.next/standalone`)
- [ ] Fluxo real S3/MinIO (PUT assinado + HEAD + GET assinado) — **bloqueado**:
      sem Docker nesta máquina; contrato coberto por `MemoryStorage`
- [ ] Processamento com fila durável entre instâncias — **decisão local**:
      fila em processo atende a Etapa 2; produção multi-instância precisa de
      Redis/BullMQ ou equivalente
- [ ] Binários ffmpeg no runner Alpine — copiados pelo tracing, não executados
      sem Docker

**Arquivos-chave**

```text
src/server/media/
  sniff.ts           magic bytes, aliases de MIME, limites de tipo
  image-processor.ts Sharp, AVIF/WebP/JPEG, blurhash, pHash
  phash.ts           DCT 32x32 sem dependência nativa
  audio-processor.ts ffmpeg AAC/Opus, loudnorm, waveform
  storage.ts         adaptador S3 + memória para testes
  queue.ts           fila em processo com concorrência e dedupe
  worker.ts          máquina de estados do asset
src/server/services/media-service.ts   presign, commit, retry, views
src/app/api/v1/assets/                 rotas de mídia
src/app/lab/assets/                    UI de estados e waveform
```

## Etapa 3 — Design system

**DoD**

- [x] Tokens de cor, tipografia, espaço, raio, sombra e movimento em
      `src/design/tokens.ts`
- [x] Seis temas com fallback seguro para chave desconhecida
- [x] Contraste WCAG 2.2 verificado por teste em todos os temas
- [x] `ThemeScope` injeta variáveis por escopo, com `color-scheme`
- [x] Componentes base: botão, link-botão, campo, input, textarea, select,
      card, badge, alerta, divisor, spinner e diálogo com foco preso
- [x] Página de amostra interativa em `/lab/design`, com troca de tema
- [x] 16 testes de design (153 no total); build com 25 rotas
- [x] Foco visível, seleção e `prefers-reduced-motion` no CSS global
- [ ] QA visual em dispositivo real e leitor de tela — **pendente**: revisão
      humana; a página de amostra existe para isso
- [ ] Fontes próprias — **decisão**: stack do sistema nesta etapa; troca é
      localizada nos tokens

**Arquivos-chave**

```text
src/design/tokens.ts          temas, variáveis, contraste WCAG
src/components/ui/            botão, campo, card, badge, alerta, diálogo
src/app/lab/design/           amostra interativa com troca de tema
docs/adr/0005-design-system.md
```

## Etapa 4 — Layouts (34)

**DoD**

- [x] 34 layouts com id estável (`l01`…`l34`), nome, família, descrição,
      faixa de fotos, capacidade de texto, grade e slots
- [x] 14 famílias editoriais: página inteira, díptico, grade, editorial,
      colagem, silêncio, linha do tempo, carta, retrato, panorama, capítulo,
      música, folha de contato e fechamento
- [x] Contrato `SpreadContent` independente do componente; o mesmo renderizador
      serve laboratório, editor e página pública
- [x] `SpreadCanvas` com CSS Grid declarativo, container queries, foto com URL
      ou gradiente de laboratório, carta, citação, legenda, data, áudio e
      ornamento
- [x] Validador `validateLayout` cobre grade retangular, áreas sem slot, slots
      duplicados, ids e faixa de fotos
- [x] Galeria `/lab/layouts` com os 34 layouts e conteúdo de exemplo
- [x] 9 testes de layout (162 no total); build com 26 rotas
- [ ] QA visual de todos os spreads em telas reais — **pendente**: revisão
      humana na galeria
- [x] CSS de impressão por layout — entregue na Etapa 12 com a versão de
      impressão 4:3
- [ ] Tratamento de proporção extrema (panorama/retrato) — **risco**: hoje
      `object-fit: cover` corta; o editor pode oferecer ajuste manual

**Arquivos-chave**

```text
src/server/layouts.ts             34 descritores, validação e filtros
src/components/spread/            SpreadCanvas + CSS de spread
src/app/lab/layouts/              galeria dos 34 layouts
```

## Etapa 5 — Auto-composição

**DoD**

- [x] Escolha de layout por quantidade de fotos, orientação, texto e papel
      (`opening`, `chapter`, `body`, `closing`)
- [x] PRNG determinístico (FNV-1a + mulberry32); mesma seed, mesmo livro
- [x] Abertura consome a primeira foto; fechamento é sempre `l34`
- [x] Seções com título ganham página de capítulo; sem foto usam `l25`
- [x] Fotos distribuídas em blocos de 1–6/9 sem perder nenhuma
- [x] Texto excedente vira spread de carta `l13`; citação sem foto também
- [x] Layout vizinho nunca se repete; família vizinha é desencorajada
- [x] Avisos explícitos: `empty_album`, `truncated`, `adjacent_repeat`,
      `closing_truncated`
- [x] Estatísticas de spreads, fotos, texto e famílias
- [x] 13 testes de composição (175 no total); `/lab/compose` para inspeção
- [ ] QA visual de seeds em dispositivo real — **pendente**: revisão humana
- [x] Música e retrospectiva na composição — Etapas 7 e 8

**Arquivos-chave**

```text
src/server/compose.ts          motor determinístico e distribuição
src/app/lab/compose/           inspeção de seeds e spreads
tests/compose.test.ts          13 testes de composição
```

## Etapa 6 — Engine do álbum

**DoD**

- [x] `BookService.preview`: lê spreads salvos quando existem; senão compõe em
      memória a partir de fotos `READY` e cartas
- [x] `BookService.apply`: persiste spreads e cartas; sem `replace` recusa
      sobrescrever (409); com `replace` apaga cartas anexadas e spreads antigos
- [x] Cartas de origem são vinculadas ao spread em vez de duplicadas; colofão
      sem origem vira nova carta `COLOPHON`
- [x] Fotos usam variante WebP perto de 1280 px; sem WebP, a maior variante
- [x] Aviso `missing_media` para asset ausente, não `READY` ou sem variante
- [x] Áudio e imagens em processamento ficam fora da composição
- [x] `GET /api/v1/albums/:id/book` e `POST .../book/compose` com Bearer,
      rate limit, OpenAPI e schema Zod
- [x] `/lab/book` pré-visualiza, aplica e mostra estatísticas/avisos
- [x] 14 testes do livro (191 no total); build com 30 rotas
- [x] Livro público (sem editToken) — entregue na Etapa 11
- [ ] Capítulos como entidade — **pendente**: `chapterId` continua nulo
- [ ] Música na composição — **próxima**: Etapa 7

**Arquivos-chave**

```text
src/server/services/book-service.ts   prévia, aplicação e mídia assinada
src/app/api/v1/albums/[id]/book/      rotas de leitura e composição
src/app/lab/book/                     laboratório da engine
tests/book-service.test.ts            14 testes de prévia/aplicação
```

## Etapa 7 — Música

**DoD**

- [x] Catálogo curado (`MusicTrack`) com título, artista, licença, URL da
      licença, chave e duração; seed idempotente com seis faixas
- [x] `AlbumTrack` aceita catálogo (`trackId`) ou áudio enviado (`assetId`), com
      snapshot de metadados, `clipKey`, ordem, ganho, trecho e fades
- [x] Clipe AAC/M4A de até 30 s por seleção, em arquivo próprio; a URL assinada
      nunca aponta para a faixa inteira
- [x] Limites: 5 faixas por álbum, 30.000 ms por clipe, sem faixa repetida;
      início/fim validados contra a duração real
- [x] Upload exige `rightsConfirmed`, título e asset `AUDIO` `READY` do próprio
      álbum; usa variante AAC/M4A quando existe
- [x] Atualização de trecho regera o clipe; remoção apaga o clipe; reordenação
      transacional compatível com `@@unique([albumId, order])`
- [x] Composição coloca a trilha depois da abertura, alternando `l23` (foto) e
      `l24` (texto), e conta `tracks` nas estatísticas
- [x] `BookService` assina clipes na prévia, persiste snapshot sem URL e resolve
      o clipe atual no modo salvo; faixa ausente vira `missing_media`
- [x] Player acessível com crédito e licença no `SpreadCanvas`
- [x] Rotas de catálogo/trilha, schemas Zod, OpenAPI e `/lab/music` com upload
      presign → PUT → commit → polling → inclusão
- [x] 20 testes de música (214 no total, 2 de integração pulados); cobertura
      93,68% statements / 82,21% branches; build com 35 rotas
- [x] Smoke HTTP: `/lab/music` 200 e OpenAPI com os quatro caminhos de música
- [ ] Provisionar `music/catalog/*.m4a` no bucket — **pendente**: o seed grava
      só metadados; sem os arquivos, adicionar do catálogo devolve 422
- [ ] Migração, S3 e ffmpeg reais — **bloqueado**: sem Postgres/Docker nesta
      máquina
- [ ] QA visual e de leitor de tela — **pendente**: browser desconectado
- [x] Música na página pública — player, crédito e licença na Etapa 11

**Arquivos-chave**

```text
src/server/services/music-service.ts   catálogo, seleção, clipe, upload e ordem
src/server/music/catalog.ts            catálogo curado de demonstração
src/server/media/audio-processor.ts    processAudio + clipAudio (AAC 30 s)
src/server/compose.ts                  spreads l23/l24 depois da abertura
src/server/services/book-service.ts    trilha na prévia, snapshot e missing_media
src/app/api/v1/music/                  catálogo
src/app/api/v1/albums/[id]/music/      trilha, item e reordenação
src/app/lab/music/                     laboratório completo da trilha
tests/music-service.test.ts            19 testes de serviço/composição
```

## Etapa 8 — Retrospectiva

**DoD**

- [x] `buildRetrospective` deriva a retrospectiva de fotos `READY`, cartas,
      músicas, pessoas, criação e publicação; nada é inventado
- [x] Fotos agrupadas pelo mês de envio; cartas e músicas pela data de criação
- [x] Estatísticas (fotos, cartas, músicas, pessoas, palavras, meses, primeira e
      última memória), resumo em pt-BR e destaques
- [x] Linha do tempo determinística com ordenação estável e rótulos pt-BR
- [x] Avisos `empty_album`, `no_photos`, `single_month` e `missing_media`
- [x] `RetrospectiveService` autentica, carrega dados em paralelo e assina as
      miniaturas WebP perto de 1280 px
- [x] `GET /api/v1/albums/:id/retrospective` com Bearer, rate limit e OpenAPI
- [x] Composição opcional insere `l25`, `l13` e `l22` antes do fechamento `l34`
- [x] Abertura e trilha consomem suas fotos antes da reserva da retrospectiva;
      fallback para outra foto do mesmo mês (`photoIds`)
- [x] Repetição intencional de `l22` não dispara `adjacent_repeat`
- [x] `BookService` persiste `data.retrospective`, expõe a view e conta spreads
      de retrospectiva em `stats` e `created`
- [x] `GET /book?retrospective=1`, `retrospective` no schema de composição e
      checkbox no `/lab/book`
- [x] `/lab/retrospective` com resumo, estatísticas, avisos, linha do tempo e
      destaques
- [x] 10 testes novos (224 no total, 2 de integração pulados); cobertura 93,70%
      statements / 82,96% branches; build com 36 rotas
- [x] Smoke HTTP: `/lab/retrospective` 200 e OpenAPI com o caminho e a tag
- [ ] Postgres/S3 reais e QA visual — **bloqueado**: sem Docker e browser
      desconectado nesta máquina
- [x] Spreads de retrospectiva salvos aparecem na página pública; seção dedicada
      continua fora do escopo

**Arquivos-chave**

```text
src/server/retrospective.ts              construtor puro, estatísticas e seleção
src/server/services/retrospective-service.ts  auth, dados e fotos assinadas
src/server/compose.ts                    l25 + l13 + l22 antes do fechamento
src/server/services/book-service.ts      retrospectiva na prévia e persistência
src/app/api/v1/albums/[id]/retrospective/  rota de leitura
src/app/lab/retrospective/               laboratório da retrospectiva
tests/retrospective-service.test.ts      10 testes de retrospectiva e livro
```

## Etapa 9 — IA de escrita

**DoD**

- [x] Provedor abstraído: `mock` local determinístico + OpenAI, Anthropic e
      Ollama via HTTP, com timeout e erros seguros
- [x] Prompt em pt-BR com regra de não inventar fatos, resistência a instruções
      dentro das notas e limite de caracteres por tamanho
- [x] `WritingService` autentica por `editToken`, aplica cota diária por álbum e
      registra uso e auditoria sem gravar as notas
- [x] `LlmUsage` persistido no Prisma e no store em memória, com provedor,
      modelo, tokens, custo e `contextHash`
- [x] `Letter.aiAssisted` persistido; criação aceita a marcação e o padrão é
      `false`
- [x] `POST /api/v1/albums/:id/writing` com Bearer, Zod, rate limit de 10/min,
      erros 502/503/504 e OpenAPI na tag `Escrita`
- [x] Custo calculado por tarifas configuráveis por milhão de tokens
- [x] `/lab/writing` gera, mostra provedor/modelo/tokens/custo/cota, copia e
      salva como carta marcada; aviso de revisão obrigatória
- [x] 20 testes novos (244 no total, 2 de integração pulados); cobertura 93,76%
      statements / 81,93% branches; build com 38 rotas
- [x] Smoke HTTP: `/lab/writing` 200 e OpenAPI com caminho, tag e `notes`
- [ ] Provedores externos reais — **pendente**: sem chaves/rede nesta máquina;
      o contrato HTTP está testado com `fetch` falso
- [ ] QA visual e de leitor de tela — **pendente**: browser desconectado
- [ ] Moderação de texto e limites de segurança — **próxima**: Etapa 13
- [ ] Streaming e job assíncrono — **decisão**: geração síncrona atende a etapa
- [x] Rótulo público de IA no livro — selo por spread e aviso geral na Etapa 11

**Arquivos-chave**

```text
src/server/writing/types.ts             tipos, rótulos e limites
src/server/writing/prompt.ts            prompt, hash e estimativa de tokens
src/server/writing/provider.ts          mock + OpenAI/Anthropic/Ollama
src/server/services/writing-service.ts  auth, cota, uso, auditoria e erros
src/app/api/v1/albums/[id]/writing/     rota de sugestão
src/app/lab/writing/                    laboratório de geração e aceite
tests/writing-service.test.ts           10 testes de serviço/cota/aceite
tests/llm-providers.test.ts             7 testes de provedores
```

## Etapa 10 — Wizard

**DoD**

- [x] Máquina de estados pura em `src/server/wizard.ts`: 7 passos, 5 obrigatórios
      (`story`, `people`, `photos`, `book`, `review`) e 2 opcionais
      (`memories`, `music`)
- [x] `WizardService` autentica por `editToken`, monta o snapshot do acervo e
      devolve progresso, bloqueios, avisos, contagens e próximo passo
- [x] `GET /api/v1/albums/:id/wizard` e `POST /api/v1/albums/:id/wizard/complete`
      com Bearer, rate limit e OpenAPI na tag `Wizard`
- [x] Conclusão idempotente: grava
      `album.settings.wizard = { completedAt, version: 1 }`, registra
      `wizard.complete` e devolve 409 `wizard_incomplete` com os bloqueios
      quando falta algo
- [x] Conclusão não publica o álbum; o status continua `DRAFT`
- [x] `/criar`: tela inicial, 7 passos, retomada por link
      `/criar#editar=<albumId>.<editToken>` e espelho em `sessionStorage`
- [x] Passo `book` exige spreads persistidos (`mode === 'stored'`), não apenas
      prévia em memória
- [x] Edição de carta aceita `aiAssisted: true` e nunca limpa a marcação
- [x] `/lab/wizard` inspeciona progresso, passos, bloqueios, avisos, contagens,
      livro e conclusão
- [x] 12 testes novos de wizard, cobertura de `aiAssisted` na atualização de
      carta e do 409 com detalhes (258 no total, 2 de integração pulados)
- [x] `npm run verify` verde: cobertura 94,05% statements/lines, 82,71% branches,
      90,9% funções; build com 43 rotas
- [x] Smoke HTTP no build: `/criar` 200, `/lab/wizard` 200, OpenAPI com os dois
      caminhos e a tag `Wizard`
- [ ] Postgres/Redis/S3/Compose reais — **pendente**: sem Docker nesta máquina
- [ ] QA visual e de leitor de tela — **pendente**: browser desconectado
- [ ] Retomada pelo rascunho do servidor — **decisão**: o álbum é criado no
      início; o link de edição é a chave de retomada e o token fica no fragmento,
      que não chega ao servidor. O `Draft` continua para o fluxo anônimo.
- [x] Publicação a partir da revisão — painel com link, QR, rotação e
      despublicação na Etapa 11

**Arquivos-chave**

```text
src/server/wizard.ts                       máquina de estados, bloqueios e progresso
src/server/services/wizard-service.ts      auth, snapshot, conclusão e auditoria
src/app/api/v1/albums/[id]/wizard/         leitura do estado
src/app/api/v1/albums/[id]/wizard/complete conclusão idempotente
src/app/criar/                             wizard, passos, tema e retomada
src/app/lab/wizard/                        inspetor do wizard
tests/wizard.test.ts                       12 testes de estado, serviço e conclusão
```

## Etapa 11 — Publicação

**DoD**

- [x] `AlbumService.publish` aceita `{ rotate }`, devolve `rotated` e preserva
      `publishedAt` ao rotacionar um link ativo
- [x] `PublicationService` resolve o token público, monta o livro com
      `BookService.publicView`, carrega pessoas/cartas e calcula o aviso de IA
- [x] `GET /api/v1/albums/:id/publication` (status), `POST
/api/v1/albums/:id/publish/rotate` (novo link) e `GET
/api/v1/publications/:token` (leitura pública); rota legada
      `/api/v1/public/:token` mantida
- [x] `/a/[token]`: página pública SSR com `SpreadCanvas`, tema, áudio nativo,
      créditos, selo/aviso de IA, skip link, `noindex` e 404 para token inválido
- [x] Painel de publicação no passo de revisão do `/criar`: publicar, rotacionar,
      despublicar, copiar link, abrir página e QR Code
- [x] QR Code gerado no cliente com `qrcode`/`toDataURL`, sem serviço externo
- [x] `BookLetter.aiAssisted` propagado nas views composta e salva
- [x] `/lab/publication` com status, ações, link, QR e leitura pública com JSON
- [x] 6 testes novos (5 de publicação + 1 de OpenAPI) cobrindo livro, IA, status,
      rotação, expiração, despublicação e spreads salvos
- [x] `npm run verify` verde: cobertura 94,07% statements/lines, 82,81% branches,
      90,8% funções; build com 48 rotas
- [x] Smoke HTTP no build: `/`, `/criar`, `/lab/publication`, `/lab/wizard` e
      OpenAPI 200; `/a/<token>` executa o serviço e falha localmente por `P2021`
      (tabela ausente), não por roteamento
- [ ] Postgres/S3/Redis reais e leitura pública com dados — **bloqueado**: sem
      Docker nesta máquina
- [ ] QA visual, teclado, leitor de tela e leitura do QR em celular —
      **pendente**: browser/dispositivo indisponíveis
- [ ] TTL de mídia para leituras longas — **risco**: URLs assinadas de 15 min;
      avaliar TTL maior ou renovação na Etapa 13/14
- [ ] Revogação por leitor, analytics e moderação — **próxima**: Etapa 13
- [x] Exportação do livro — impressão/PDF, manifesto e ZIP na Etapa 12

**Arquivos-chave**

```text
src/server/services/publication-service.ts  token, livro, pessoas, IA e status
src/server/services/album-service.ts        publish com rotação
src/server/services/book-service.ts         publicView e aiAssisted
src/app/a/[token]/                          página pública e estilos
src/app/criar/publication-panel.tsx         publicar, rotacionar, despublicar e QR
src/app/criar/steps/review-step.tsx         integração do painel na revisão
src/components/spread/book-content.ts       spread salvo → contrato visual
src/app/lab/publication/                    laboratório da publicação
tests/publication-service.test.ts           5 testes de publicação
```

## Etapa 12 — Exportações

**DoD**

- [x] `/a/[token]/imprimir`: versão de impressão pública com `SpreadCanvas`,
      capa, spreads e créditos, `@page 320mm × 240mm`, `noindex` e botão
      “Imprimir / Salvar como PDF”
- [x] `/imprimir`: versão autenticada que lê o link de edição do fragmento ou
      `sessionStorage`, busca o livro salvo e avisa quando a prévia é em memória
- [x] `SpreadCanvas` aceita `loading`; a impressão usa `eager`
- [x] `GET /api/v1/albums/:id/export` devolve manifesto com álbum, livro,
      pessoas, cartas, música, spreads, IA, arquivos e avisos
- [x] `GET /api/v1/albums/:id/export/archive` gera ZIP com `manifest.json`,
      `livro.txt`, `LEIA-ME.txt`, variantes de foto e clipes de áudio
- [x] Fotos deduplicadas, variantes processadas sem EXIF/GPS, limite de 200 MB
      (`413 export_too_large`) e avisos de mídia ausente sem derrubar o ZIP
- [x] Rate limit de exportação (6/min), Bearer, `Content-Disposition` e
      `Cache-Control: no-store`
- [x] `/lab/export` com manifesto, contagens, arquivos, avisos, download do ZIP
      e links de impressão
- [x] 7 testes novos (6 exportação + 1 OpenAPI) cobrindo manifesto, ZIP, prévia,
      mídia ausente, limite e token inválido
- [x] `npm run verify` verde: cobertura 93,76% statements/lines, 82,17% branches,
      90,9% funções; build com 53 rotas
- [x] Smoke HTTP: `/`, `/criar`, `/imprimir`, `/lab/export`,
      `/lab/publication` e OpenAPI 200; impressão pública falha localmente por
      `P2021` (tabela ausente), não por roteamento
- [ ] Impressão/PDF e ZIP com Postgres/S3 reais — **bloqueado**: sem Docker
- [ ] QA visual, impressora, teclado e leitor de tela — **pendente**: browser e
      impressora indisponíveis
- [ ] ZIP grande com streaming — **risco**: hoje é montado em memória com limite
      de 200 MB; avaliar na Etapa 13/14
- [ ] PDF server-side, EPUB/DOCX, sumário e números de página — **decisão**:
      fora do escopo; o PDF é a impressão do navegador
- [ ] Exportar originais com EXIF — **decisão**: não exportar por privacidade
- [ ] Confiança, moderação e retenção — **próxima**: Etapa 13

**Arquivos-chave**

```text
src/server/services/export-service.ts     manifesto, ZIP, texto e créditos
src/app/api/v1/albums/[id]/export/        manifesto e arquivo
src/app/a/[token]/imprimir/               impressão pública
src/app/imprimir/                         impressão pelo link de edição
src/components/spread/print-book.tsx      capa, spreads e créditos
src/components/spread/print-book.module.css  @page 4:3 e quebras de página
src/app/lab/export/                       laboratório de exportação
tests/export-service.test.ts              6 testes de manifesto/ZIP/limites
```

## Etapa 13 — Confiança

**DoD**

- [x] Denúncia anônima em livro publicado (`POST
/api/v1/publications/:token/report`), motivos `PRIVACY`, `HARASSMENT`,
      `COPYRIGHT` e `OTHER`, estados `OPEN`, `REVIEWING`, `ACTIONED` e
      `DISMISSED`; nenhum nome, e-mail ou IP de quem denuncia é persistido
- [x] Fila do criador em `/criar` (revisão) e `/lab/trust`: marcar em análise,
      resolver, arquivar e resolver + despublicar; transições inválidas em 409;
      toda mudança gera auditoria sem detalhes pessoais
- [x] Formulário público `/a/[token]/denunciar` com protocolo, limite de 2.000
      caracteres e aviso de que não há moderação externa
- [x] Retenção configurável (`RETENTION_ALBUM_DAYS=30`, `ASSET_HOURS=24`,
      `DRAFT_DAYS=30`, `REPORT_DAYS=180`), com plano, dry-run e execução em
      `/api/v1/maintenance/retention`; limpeza de assets pendentes/falhos/sem
      álbum, rascunhos vencidos e denúncias encerradas antigas
- [x] Exclusão definitiva pelo criador (`POST /api/v1/albums/:id/purge`) com
      confirmação do slug; apaga banco, originais, variantes e clipes, e mantém
      a auditoria com slug, data e contagem, sem conteúdo
- [x] Cabeçalhos de segurança em `next.config.ts` via `src/lib/security.ts`:
      CSP, HSTS em produção, `nosniff`, `X-Frame-Options: DENY`,
      Permissions-Policy, COOP; `/a/*` com `no-referrer`, `noindex` e
      `Cache-Control: private, no-store`
- [x] Rotas de manutenção protegidas por `MAINTENANCE_SECRET` e
      `x-maintenance-key`; sem segredo devolvem `503 maintenance_disabled`, com
      chave errada devolvem o mesmo `404` de token inválido; limite de 30/min
- [x] Observabilidade mínima (`GET /api/v1/maintenance/observability`) e
      auditoria por álbum (`GET /api/v1/albums/:id/audit`), além de `/health` e
      `/ready` já existentes
- [x] Transparência de IA e privacidade na página `/confianca`, com retenção,
      denúncia, limites e pendências declaradas
- [x] Runbook `docs/operations.md` e scripts `scripts/backup.sh` /
      `scripts/backup.ps1` para Postgres + storage, com ensaio de restauração
      descrito
- [x] 22 testes novos (denúncia, retenção, observabilidade, segurança,
      manutenção e OpenAPI); `npm run verify` verde com **293 testes passed, 2
      skipped**, cobertura **93,79% statements/lines, 82,54% branches, 90,97%
      funções** e build com **63 rotas**
- [x] Smoke HTTP de produção: `/`, `/confianca`, `/criar`, `/lab/trust`,
      OpenAPI e `/health` em 200; `/ready` e manutenção sem segredo em 503;
      `/a/*` em 500 local por `P2021` (tabela ausente), não por roteamento;
      headers de `/confianca` e `/a/*` conferidos
- [ ] Moderação humana externa / fila administrativa — **decisão**: fora do
      escopo; a denúncia vai para o criador do livro
- [ ] Retenção, purge, backup e restauração com Postgres/S3 reais —
      **bloqueado**: sem Docker nesta máquina
- [ ] Ensaio de restore e alertas de produção — **pendente**: depende de
      infraestrutura e provedor de deploy
- [ ] CSP com nonce (sem `unsafe-inline`) — **risco**: o bootstrap do Next atual
      exige inline; reavaliar no lançamento
- [ ] QA visual, teclado e leitor de tela das novas telas — **pendente**: sem
      browser/leitor nesta máquina

**Decisões**

- A denúncia é do álbum, não de uma página; o criador recebe a fila e decide.
  Não há painel administrativo global nem contrato de SLA.
- O token de manutenção é separado do `APP_SECRET` e do token de edição. A
  ausência do segredo desabilita a rota em vez de abri-la.
- Resolver + despublicar resolve a denúncia primeiro e só então despublica; se
  a despublicação falhar, a denúncia permanece registrada.
- Excluir um álbum limpa imediatamente o token público e o `publishedAt`,
  mesmo antes da purga definitiva.
- O purge preserva a linha de auditoria com `albumId: null`, slug e contagens.
- Falha de storage na retenção vira `warning` e não impede a limpeza do banco;
  a próxima execução é idempotente.

**Arquivos-chave**

```text
src/server/services/report-service.ts        denúncia, fila e transições
src/server/services/retention-service.ts     plano, purga e limpeza
src/server/services/observability-service.ts snapshot e auditoria
src/lib/security.ts                          CSP e cabeçalhos puros
next.config.ts                               headers globais, /a/* e /api/*
src/server/route-helpers.ts                  gate de manutenção e limites
src/app/api/v1/publications/[token]/report/  denúncia pública
src/app/api/v1/albums/[id]/reports/          fila e resolução
src/app/api/v1/albums/[id]/audit/            auditoria do álbum
src/app/api/v1/albums/[id]/purge/            exclusão definitiva
src/app/api/v1/maintenance/retention/        plano/execução
src/app/api/v1/maintenance/observability/    retrato operacional
src/app/a/[token]/denunciar/                 formulário público
src/app/confianca/                           transparência e privacidade
src/app/criar/reports-panel.tsx              fila no wizard
src/app/lab/trust/                           laboratório de confiança
tests/report-service.test.ts                 7 testes
tests/retention-service.test.ts              5 testes
tests/observability-service.test.ts          3 testes
tests/security.test.ts                       4 testes
docs/operations.md                           runbook e backup
scripts/backup.sh, scripts/backup.ps1        cópia de banco + storage
```

## Etapa 14 — Lançamento

**DoD**

- [x] Landing pública `/` com proposta, o que entra no livro, os sete passos,
      os seis temas, confiança, FAQ e chamadas para criar; metadados
      `index, follow` e `robots.txt` liberando apenas `/`, `/como-funciona` e
      `/confianca`
- [x] Guia público `/como-funciona` com pré-requisitos, detalhe dos sete passos,
      bloqueios, pós-publicação, privacidade e problemas comuns
- [x] Onboarding do wizard com link para o guia na tela inicial
- [x] Guia do criador em `docs/guia-do-criador.md`, incluindo link de edição,
      TTL de 365 dias, impressão/ZIP, denúncia e exclusão
- [x] Deploy de referência em `docs/deploy.md` e
      `docker-compose.prod.yml`: Postgres/Redis/MinIO sem portas públicas, app
      em `127.0.0.1:3000`, healthcheck, `no-new-privileges`, migrador, proxy,
      TLS, CORS, observabilidade, retenção, backup, rollback e checklist
- [x] QA de consistência: TTL público corrigido para 365 dias no README e no
      relatório da Etapa 11; `robots.txt` revisto; Prettier em todo o projeto
- [x] 4 testes de lançamento (robots, compose de produção, existência/conteúdo
      dos guias e migrações sem BOM); `npm run verify` verde com **297 testes
      passed, 2 skipped**, cobertura **93,76% statements/lines, 82,54% branches,
      90,97% funções** e build com **64 rotas**
- [x] Smoke HTTP do build final: `/`, `/como-funciona`, `/confianca`, `/criar`,
      `/lab/trust`, `/api/openapi.json`, `/robots.txt` e `/health` em 200;
      `/ready` e manutenção sem segredo em 503; `/a/*` em 500 local por tabela
      ausente
- [ ] Deploy real com Docker, Postgres, Redis e S3 — **bloqueado**: sem Docker
      nesta máquina; o Compose de produção é referência não executada
- [ ] CI verde e imagem publicada — **pendente**: o repositório será enviado ao
      GitHub, mas o workflow não rodou localmente
- [ ] QA visual, teclado, leitor de tela e impressora — **pendente**: sem
      browser/leitor/impressora nesta máquina
- [ ] Backup/restauração reais e alertas do provedor — **pendente**: depende de
      infraestrutura e credenciais
- [ ] Nonce de CSP, fila de mídia distribuída e múltiplas réplicas —
      **decisão**: evolução pós-lançamento; hoje a fila é em processo

**Decisões**

- A landing é pública e indexável; o livro, o wizard e os laboratórios continuam
  `noindex`. O `robots.txt` é a segunda camada, não a única.
- O onboarding é documentação + wizard, sem tour interativo nem conta. A tela
  inicial aponta para o guia e o guia aponta para `/criar`.
- O guia do criador vive em dois lugares: página navegável para quem chega e
  Markdown no repositório para operação/offline. O conteúdo é o mesmo.
- O Compose de produção é uma referência auditável, não um deploy validado. Ele
  não publica banco, Redis ou MinIO e exige segredos por variável de ambiente.
- Uma réplica do app é o padrão por causa da fila de mídia em memória. Escalar
  horizontalmente exige trocar a fila antes.
- O repositório será publicado com os relatórios e o histórico de decisões; logs
  locais de verificação não entram no Git.

**Arquivos-chave**

```text
src/app/page.tsx                 landing pública
src/app/landing.module.css       estilos da landing
src/app/como-funciona/           guia público dos sete passos
src/app/criar/start-screen.tsx   link para o guia no onboarding
public/robots.txt                allow público / disallow privado
docs/guia-do-criador.md          guia de uso em português
docs/deploy.md                   deploy, proxy, TLS, observabilidade
docker-compose.prod.yml          referência de produção
tests/launch.test.ts             4 testes de materiais de lançamento
```

## Publicação

- [x] Repositório Git inicializado e enviado ao GitHub:
      <https://github.com/kisemonsk-lgtm/nosso-livro>
- [x] README, PLAN, relatórios e guias versionados
- [x] CI verde no GitHub Actions — `verify` e `docker` passaram no run
      `46460712008`
