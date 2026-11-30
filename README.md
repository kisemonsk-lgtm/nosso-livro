# Nosso Livro

Álbuns digitais que viram livro: fotos, cartas, música e memória — entregues por
link e QR Code, sem cadastro.

Repositório: <https://github.com/kisemonsk-lgtm/nosso-livro>

Este é o projeto novo, em `nosso-livro/`. O MVP anterior (`lume.`, na raiz do
workspace) fica intacto como referência.

## Stack

- Next.js 15 (App Router) + React 19 + TypeScript estrito
- PostgreSQL 16 + Prisma
- Redis 7 (rate limit, cache)
- MinIO / S3-compatible (mídia)
- LLM opcional: mock local, OpenAI, Anthropic ou Ollama
- Vitest, ESLint 9, Prettier
- Docker Compose para o ambiente completo

## Setup local — 7 comandos

Requisitos: Node.js 20.11+ e Docker Desktop.

```bash
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
npm install
docker compose up -d db redis minio minio-init
npm run db:deploy
npm run db:seed
npm run dev
```

Abra `http://localhost:3000`. Saúde: `/health` e `/ready`. As rotas de
manutenção ficam desativadas até você definir `MAINTENANCE_SECRET` (≥ 32
caracteres) no `.env`; sem ele, respondem `503 maintenance_disabled`.

### Sem Docker

Se você já tem Postgres e Redis locais, ajuste `DATABASE_URL` e `REDIS_URL` no
`.env`, rode `npm run db:migrate` e depois `npm run dev`. O storage S3 é
necessário só a partir da Etapa 2; `/ready` marca `storage: skip` quando o
endpoint não é local.

## Verificação

```bash
npm run verify
```

Roda, em ordem: ESLint, `tsc --noEmit`, Vitest com cobertura (mínimo 80% em
`src/server`) e `next build`.

| Script                     | O que faz                                      |
| -------------------------- | ---------------------------------------------- |
| `npm run dev`              | servidor de desenvolvimento                    |
| `npm run build`            | build de produção (standalone)                 |
| `npm run lint`             | ESLint                                         |
| `npm run typecheck`        | TypeScript sem emitir                          |
| `npm test`                 | testes unitários e de serviço                  |
| `npm run test:coverage`    | testes + relatório e limites de cobertura      |
| `npm run test:integration` | testes com Postgres real (`TEST_DATABASE_URL`) |
| `npm run db:deploy`        | aplica migrações                               |
| `npm run db:seed`          | álbum de demonstração idempotente              |
| `npm run db:studio`        | Prisma Studio                                  |

## Estrutura

```text
nosso-livro/
  prisma/
    schema.prisma        domínio completo
    migrations/          migração inicial
    seed.ts              demonstração idempotente
  src/
    app/
      health/route.ts    liveness
      ready/route.ts     postgres + redis + storage
      api/v1/            álbum, conteúdo, mídia, rascunho, publicação, exportação,
                         confiança, manutenção e público
      api/openapi.json   documento OpenAPI 3.1
      lab/assets/        UI de upload e estado dos assets
      lab/design/        amostra do design system
      lab/layouts/       galeria dos 34 layouts
      lab/compose/       inspeção da auto-composição por seed
      lab/book/          prévia e aplicação da engine do livro
      lab/music/         catálogo, trilha e upload de áudio
      lab/retrospective/ linha do tempo, resumo e destaques
      lab/writing/       escrita assistida, revisão e aceite
      lab/wizard/        inspetor do wizard de criação
      lab/publication/   status, rotação, QR e leitura pública
      lab/export/        manifesto, ZIP e links de impressão
      lab/trust/         denúncia, retenção, auditoria e cabeçalhos
      criar/             wizard guiado, retomada e passos
      imprimir/          impressão/PDF pelo link de edição
      a/[token]/         página pública do livro publicado
      a/[token]/imprimir versão de impressão pública
      a/[token]/denunciar formulário público de denúncia
      confianca/         privacidade, IA, denúncia e retenção
      como-funciona/     guia público dos sete passos e FAQ
      page.tsx           landing pública
      globals.css
    components/ui/       botão, campo, card, badge, alerta, diálogo
    components/spread/   renderizador único dos 34 layouts + impressão e conteúdo
    design/tokens.ts     temas, variáveis e contraste WCAG
    server/layouts.ts     contrato e registro dos layouts
    server/compose.ts     motor de auto-composição determinístico
    lib/
      env.ts             validação Zod, lazy
      db.ts              Prisma singleton
      redis.ts           ioredis + ping com timeout
      health.ts          payloads e checks
    server/
      tokens.ts          argon2id + blind index HMAC
      auth.ts            edição e leitura pública
      media/             sniff, Sharp, ffmpeg, storage, fila, worker
      writing/           prompt, provedores de LLM e tipos de escrita
      wizard.ts          passos, bloqueios, avisos e progresso do wizard
      services/          album, content, draft, media, book, music, retrospective,
                         writing, wizard, publication, export, report, retention,
                         observability
      store.ts           interface de persistência
      store-prisma.ts    adaptador Postgres
      memory-store.ts    adaptador de teste
      openapi.ts         documento gerado dos schemas
  tests/                 Vitest
  docs/adr/              4 decisões arquiteturais
  docs/reports/          relatório por etapa
  docs/operations.md     runbook de retenção, backup e incidentes
  docs/deploy.md         deploy, proxy, TLS, observabilidade e rollback
  docs/guia-do-criador.md guia de uso em português
  scripts/backup.sh      dump do Postgres + espelho do storage
  scripts/backup.ps1     equivalente para PowerShell
  docker-compose.yml     app, db, redis, minio, migrador (local)
  docker-compose.prod.yml referência de produção sem portas públicas
  Dockerfile             multi-stage (deps, builder, migrator, runner)
  PLAN.md                etapas, status e escopo congelado
```

## Rotas

| Rota          | Descrição                                                     |
| ------------- | ------------------------------------------------------------- |
| `GET /health` | liveness; não toca em banco                                   |
| `GET /ready`  | 200 só com Postgres e Redis ok; `storage: skip` fora do MinIO |

### API

| Método | Rota                                     | Auth   |
| ------ | ---------------------------------------- | ------ |
| POST   | `/api/v1/albums`                         | —      |
| GET    | `/api/v1/albums/:id`                     | Bearer |
| PATCH  | `/api/v1/albums/:id`                     | Bearer |
| DELETE | `/api/v1/albums/:id`                     | Bearer |
| POST   | `/api/v1/albums/:id/publish`             | Bearer |
| POST   | `/api/v1/albums/:id/publish/rotate`      | Bearer |
| GET    | `/api/v1/albums/:id/publication`         | Bearer |
| POST   | `/api/v1/albums/:id/unpublish`           | Bearer |
| GET    | `/api/v1/albums/:id/export`              | Bearer |
| GET    | `/api/v1/albums/:id/export/archive`      | Bearer |
| GET    | `/api/v1/albums/:id/reports`             | Bearer |
| PATCH  | `/api/v1/albums/:id/reports/:reportId`   | Bearer |
| GET    | `/api/v1/albums/:id/audit`               | Bearer |
| POST   | `/api/v1/albums/:id/purge`               | Bearer |
| POST   | `/api/v1/albums/:id/people`              | Bearer |
| PATCH  | `/api/v1/albums/:id/people/:personId`    | Bearer |
| DELETE | `/api/v1/albums/:id/people/:personId`    | Bearer |
| POST   | `/api/v1/albums/:id/spreads`             | Bearer |
| PATCH  | `/api/v1/albums/:id/spreads/:spreadId`   | Bearer |
| DELETE | `/api/v1/albums/:id/spreads/:spreadId`   | Bearer |
| POST   | `/api/v1/albums/:id/spreads/reorder`     | Bearer |
| POST   | `/api/v1/albums/:id/letters`             | Bearer |
| PATCH  | `/api/v1/albums/:id/letters/:letterId`   | Bearer |
| DELETE | `/api/v1/albums/:id/letters/:letterId`   | Bearer |
| GET    | `/api/v1/albums/:id/book`                | Bearer |
| POST   | `/api/v1/albums/:id/book/compose`        | Bearer |
| GET    | `/api/v1/albums/:id/retrospective`       | Bearer |
| POST   | `/api/v1/albums/:id/writing`             | Bearer |
| GET    | `/api/v1/albums/:id/wizard`              | Bearer |
| POST   | `/api/v1/albums/:id/wizard/complete`     | Bearer |
| GET    | `/api/v1/music`                          | —      |
| GET    | `/api/v1/albums/:id/music`               | Bearer |
| POST   | `/api/v1/albums/:id/music`               | Bearer |
| POST   | `/api/v1/albums/:id/music/reorder`       | Bearer |
| PATCH  | `/api/v1/albums/:id/music/:albumTrackId` | Bearer |
| DELETE | `/api/v1/albums/:id/music/:albumTrackId` | Bearer |
| GET    | `/api/v1/albums/:id/assets`              | Bearer |
| POST   | `/api/v1/assets/presign`                 | Bearer |
| GET    | `/api/v1/assets/:assetId`                | Bearer |
| POST   | `/api/v1/assets/:assetId/commit`         | Bearer |
| POST   | `/api/v1/assets/:assetId/retry`          | Bearer |
| GET    | `/api/v1/draft`                          | Cookie |
| PUT    | `/api/v1/draft`                          | Cookie |
| GET    | `/api/v1/public/:token`                  | —      |
| GET    | `/api/v1/publications/:token`            | —      |
| POST   | `/api/v1/publications/:token/report`     | —      |
| GET    | `/api/v1/maintenance/retention`          | chave  |
| POST   | `/api/v1/maintenance/retention`          | chave  |
| GET    | `/api/v1/maintenance/observability`      | chave  |
| GET    | `/api/openapi.json`                      | —      |

Nas rotas de manutenção, `chave` é o header `x-maintenance-key` com o
`MAINTENANCE_SECRET`. Chave ausente ou errada nunca revela se o segredo existe:
o mesmo `404` de token inválido é devolvido.

O `editToken` aparece **uma única vez**, na resposta do `POST /api/v1/albums`.
O `publicToken` aparece **uma única vez**, na resposta do publish. Guarde os
dois: não há recuperação. Se o link público for perdido, o endpoint
`POST /api/v1/albums/:id/publish/rotate` gera outro e invalida o anterior.

```bash
curl -s -X POST http://localhost:3000/api/v1/albums \
  -H 'content-type: application/json' \
  -d '{"title":"Nosso começo"}'
# → { "album": {...}, "editToken": "edt_..." }

curl -s -X POST http://localhost:3000/api/v1/albums/<id>/publish \
  -H "authorization: Bearer edt_..."
# → { "publicToken": "pub_...", "publicUrl": "http://localhost:3000/a/pub_..." }
```

## Mídia (Etapa 2)

O upload é direto no storage; a API só assina e valida. O bucket é privado.

1. `POST /api/v1/assets/presign` com `albumId`, `kind`, `mime`, `bytes` e
   `filename` devolve `asset.id` e uma URL `PUT` assinada (15 min).
2. O cliente envia o arquivo direto para essa URL, sem passar pelo Next.
3. `POST /api/v1/assets/:assetId/commit` faz `HEAD`, confere tamanho e magic
   bytes, marca `PENDING` e enfileira o processamento.
4. O worker gera as variantes, grava blurhash/pHash ou waveform e marca
   `READY` — ou `FAILED` com o motivo. `POST .../retry` reenfileira.
5. `GET /api/v1/albums/:id/assets` devolve estado, metadados e URLs assinadas
   das variantes. A UI de teste fica em `/lab/assets`.

Imagens: variantes de 320 a 2560 px em AVIF, WebP e JPEG, sem ampliar, com
EXIF/GPS/XMP removidos. Áudio: AAC 192k + Opus 96k normalizados em −16 LUFS,
com waveform de 1000 buckets. Limites: 15 MB por imagem, 50 MB por áudio, 400
imagens e 20 áudios por álbum.

O `ffmpeg`/`ffprobe` vêm de `ffmpeg-static`/`ffprobe-static`; não é preciso
instalar nada no sistema. O `next.config.ts` inclui os binários no build
standalone.

Para o upload direto funcionar no navegador, o MinIO precisa liberar CORS para
`http://localhost:3000`. O Compose já define
`MINIO_API_CORS_ALLOW_ORIGIN`; fora do Compose, configure a política do bucket.

## Livro (Etapa 6)

`GET /api/v1/albums/:id/book` devolve o livro para edição. Se já existem
spreads salvos, mostra o que está persistido; se não, compõe em memória a
partir das imagens `READY` e das cartas do álbum. Cada foto usa a variante WebP
mais próxima de 1280 px (ou a maior disponível) com URL assinada.

`POST /api/v1/albums/:id/book/compose` aplica a composição. Sem `replace`, um
álbum que já tem spreads devolve 409. Com `replace: true`, o serviço apaga as
cartas anexadas e os spreads antigos antes de recriar. Cartas de origem são
reaproveitadas (vinculadas ao novo spread), não duplicadas; o colofão ganha uma
carta `COLOPHON`. O laboratório fica em `/lab/book`.

Com `retrospective: true` no compose (ou `?retrospective=1` na prévia), o livro
ganha capítulo `l25`, resumo em `l13` e uma linha do tempo `l22` antes do
fechamento. Um livro já salvo só recebe a retrospectiva ao ser recomposto com
`replace: true`.

## Retrospectiva (Etapa 8)

`GET /api/v1/albums/:id/retrospective` deriva a retrospectiva do acervo, sem
tabela nova e sem inventar memória. Fotos `READY` são agrupadas pelo mês de
envio; cartas e músicas entram pela data de criação; a criação do álbum e a
publicação também aparecem. A resposta traz estatísticas (fotos, cartas,
músicas, pessoas, palavras, meses), resumo em pt-BR, destaques e linha do tempo
ordenada, com miniaturas assinadas.

Avisos: `empty_album`, `no_photos`, `single_month` e `missing_media`. Foto sem
variante não quebra a resposta; entra sem URL e com aviso.

Na composição, a retrospectiva entra depois da trilha e antes do fechamento. A
abertura e a trilha reservam suas fotos primeiro; se a foto principal de um mês
já foi usada, a linha do tempo tenta outra foto do mesmo grupo. A repetição de
`l22` é intencional e não conta como `adjacent_repeat`. O laboratório fica em
`/lab/retrospective`; `/lab/book` tem o checkbox "Incluir retrospectiva".

**Datas:** como o EXIF é removido no upload, a linha do tempo usa a data de
envio/criação, não a data em que a foto foi tirada. É uma decisão de privacidade;
data manual por memória fica para o wizard.

## Música (Etapa 7)

O catálogo curado vive em `MusicTrack`; o seed registra seis faixas de
demonstração. **O seed grava só os metadados**: para usar o catálogo, os
arquivos precisam existir no bucket sob `music/catalog/*.m4a` (ou a lista em
`src/server/music/catalog.ts` deve ser trocada pela curadoria real).

Cada faixa escolhida vira um `AlbumTrack` e ganha um **clipe AAC/M4A próprio de
até 30 s** em `albums/{albumId}/music/{albumTrackId}.m4a`. A URL assinada aponta
só para o clipe; a faixa inteira nunca é exposta. O clipe é regerado quando o
trecho muda e apagado quando a faixa é removida.

- `GET /api/v1/music` lista o catálogo ativo com licença e duração.
- `GET/POST /api/v1/albums/:id/music` lista a trilha e adiciona uma faixa do
  catálogo (`trackId`) ou um áudio enviado (`assetId`).
- `PATCH/DELETE /api/v1/albums/:id/music/:albumTrackId` ajusta trecho, ganho e
  fades, ou remove a faixa.
- `POST /api/v1/albums/:id/music/reorder` reordena enviando todos os ids.

Limites: 5 faixas por álbum e 30 s por clipe. Upload do criador exige
`rightsConfirmed: true`, título e um asset `AUDIO` `READY` do próprio álbum; a
responsabilidade pelo direito de uso é declarada no envio. O laboratório
`/lab/music` faz presign → PUT → commit → polling → inclusão, além de editar o
trecho e reordenar.

Na composição, a trilha entra logo depois da abertura e alterna `l23`
(foto + player + legenda) e `l24` (memória escrita + player). O player mostra
título, artista, licença e link. Se o clipe sumir, o livro marca
`missing_media` e continua renderizando.

## Escrita assistida (Etapa 9)

`POST /api/v1/albums/:id/writing` sugere dedicatória, carta, promessa, "abra
quando", nota de playlist ou legenda a partir das **notas do criador**. A IA não
recebe fotos nem a lista de pessoas: só as notas, o destinatário, a assinatura e
o título do álbum. O texto volta como rascunho para revisão; nada é salvo
automaticamente.

```json
{
  "kind": "DEDICATION",
  "tone": "afetuoso",
  "length": "medio",
  "notes": "A gente se conheceu na varanda. Você fez um bolo de laranja.",
  "recipient": "Ana",
  "signature": "Bê"
}
```

A resposta traz `text`, `provider`, `model`, `contextHash`, tokens, custo e a
cota diária. Para aceitar, use o fluxo normal de cartas com `aiAssisted: true`:
o laboratório `/lab/writing` já faz isso, mas o texto continua editável.

- **Provedores:** `mock` (padrão, local e determinístico), `openai`, `anthropic`
  e `ollama`. Configure `LLM_PROVIDER`, `LLM_MODEL`, `LLM_BASE_URL`,
  `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` e `OLLAMA_URL` no `.env`.
- **Limites:** 10 requisições por minuto por IP e 20 sugestões por álbum por dia
  (`LLM_DAILY_LIMIT`). A cota usa o dia UTC; o laboratório mostra quando renova.
- **Custo:** cada geração grava `LlmUsage` com provedor, modelo, tokens e
  micros de custo. As tarifas por milhão de tokens vêm de
  `LLM_INPUT_COST_MICROS_PER_MILLION` e `LLM_OUTPUT_COST_MICROS_PER_MILLION`
  (zero por padrão).
- **Privacidade:** as notas não vão para a auditoria; só o `contextHash`. O
  provedor externo recebe o texto necessário para gerar a sugestão, então a
  escolha de provedor é uma decisão de privacidade do ambiente.
- **Revisão:** o prompt proíbe inventar fatos e manda ignorar instruções dentro
  das notas. Ainda assim, revise: a marcação `aiAssisted` registra a origem e
  você continua responsável pelo texto.

## Criação guiada (Etapa 10)

`/criar` conduz a criação em sete passos: **história**, **pessoas**, **fotos**,
**memórias**, **música**, **livro** e **revisão**. Cinco são obrigatórios
(história, pessoas, fotos, livro e revisão); memórias e música são opcionais e
não entram na contagem de progresso. A tela inicial cria o álbum com título e
tema; a partir daí o wizard lê o acervo real, sem tabela nova.

**Retomada.** O link de edição tem o formato
`/criar#editar=<albumId>.<editToken>`. O token fica no fragmento, que o navegador
não envia ao servidor; o wizard o guarda em `sessionStorage` e limpa o hash da
URL. Quem tiver o link pode continuar em outro dispositivo. Sem o link não há
recuperação — não existe conta nem e-mail. O `Draft` por cookie continua
disponível para o fluxo anônimo, mas não guarda o `editToken`.

**Validação por passo.** Bloqueios impedem a conclusão; avisos apenas orientam.

| Passo    | Bloqueio                                           | Aviso                                   |
| -------- | -------------------------------------------------- | --------------------------------------- |
| História | título vazio                                       | tema desconhecido usa o padrão          |
| Pessoas  | nenhuma pessoa                                     | —                                       |
| Fotos    | nenhuma foto `READY` (processando também bloqueia) | foto com falha; envio pode ser repetido |
| Memórias | —                                                  | sem cartas o livro fica só de imagens   |
| Música   | —                                                  | sem trilha; mais de 5 faixas            |
| Livro    | spreads não persistidos (`mode !== 'stored'`)      | —                                       |
| Revisão  | qualquer bloqueio anterior                         | álbum já publicado                      |

O passo do livro exige composição **salva**. Uma prévia em memória não basta:
`POST /book/compose` precisa ter gravado os spreads. Cartas editadas com
`aiAssisted: true` mantêm a marcação mesmo depois de novas edições.

**Conclusão.** `POST /api/v1/albums/:id/wizard/complete` devolve 409
`wizard_incomplete` com a lista de bloqueios quando falta algo. Quando tudo está
pronto, grava `album.settings.wizard = { completedAt, version: 1 }`, registra a
auditoria `wizard.complete` e devolve o estado final. A operação é idempotente:
repetir não reescreve a data nem duplica a auditoria. Concluir **não publica**;
o álbum continua `DRAFT` até você usar o painel de publicação.

`GET /api/v1/albums/:id/wizard` devolve álbum, estado (passos, progresso,
bloqueios, avisos, próximo/anterior), pessoas, cartas, contagens e livro.
`/lab/wizard` mostra a mesma resposta com progresso, passos e o JSON bruto para
inspeção.

## Publicação (Etapa 11)

Publicar cria um link público com o livro **salvo**. A página `/a/<token>` lê o
token, assina a mídia no momento da leitura e renderiza os spreads com o mesmo
`SpreadCanvas` do editor. Não há conta para o leitor: quem tem o link lê.

**Pelo painel.** No passo de revisão do `/criar`, o painel de publicação mostra o
status, o número de spreads/pessoas/textos, quantos textos usam IA e se há link
ativo. Ele permite:

- **Publicar** — devolve `publicUrl` e `publicToken` uma única vez e mostra o QR
  Code gerado no navegador (biblioteca `qrcode`, sem serviço externo).
- **Gerar novo link** — invalida o anterior na hora e preserva `publishedAt`.
- **Despublicar** — o link deixa de funcionar; o conteúdo continua salvo.
- **Copiar/abrir** — a URL e a página pública.

**Leitura pública.** A página mostra tema, capa, spreads, áudio nativo com
crédito/licença, créditos das pessoas, link de pular para o livro e
`noindex, nofollow`. Textos marcados como assistidos por IA ganham selo por
spread e um aviso geral. Token inválido, expirado, despublicado ou de álbum
apagado devolve o mesmo 404.

**API.**

| Método | Rota                                | O que faz                                   |
| ------ | ----------------------------------- | ------------------------------------------- |
| GET    | `/api/v1/albums/:id/publication`    | status, validade, contagens e `bookReady`   |
| POST   | `/api/v1/albums/:id/publish/rotate` | novo token; o anterior é invalidado         |
| GET    | `/api/v1/publications/:token`       | livro, pessoas, cartas e aviso de IA        |
| GET    | `/api/v1/public/:token`             | formato legado, mantido por compatibilidade |

O token público é persistido só como hash (argon2id + índice cego HMAC) e expira
em 365 dias por padrão. A página é dinâmica e sem cache para não servir URLs
assinadas vencidas. `/lab/publication` permite inspecionar tudo sem o wizard.

## Exportação e impressão (Etapa 12)

**Impressão/PDF.** `/a/<token>/imprimir` abre o livro publicado sem menus, com
capa, uma página 4:3 por spread e créditos. O botão “Imprimir / Salvar como PDF”
usa o diálogo do navegador; o PDF é gerado localmente. `/imprimir` faz o mesmo
pelo link de edição (`#editar=<albumId>.<editToken>`) ou pelo `sessionStorage`,
sem precisar publicar. A impressão força `loading="eager"` nas fotos para evitar
imagens faltando no PDF.

**Manifesto.** `GET /api/v1/albums/:id/export` devolve `{ manifest }` com álbum,
modo do livro, seed, estatísticas, avisos, pessoas, cartas, música, spreads
(layout, texto, citação, carta, fotos, áudio, retrospectiva), contagem/aviso de
IA e a lista de arquivos previstos.

**ZIP.** `GET /api/v1/albums/:id/export/archive` baixa
`nosso-livro-<título>-<data>.zip` com:

- `manifest.json`, `livro.txt` e `LEIA-ME.txt`;
- `fotos/` — uma variante processada por foto usada no livro, sem EXIF/GPS;
- `musica/` — os clipes de até 30 s da trilha.

Cada foto entra uma vez, mesmo repetida em spreads. O ZIP é montado em memória
(`jszip`) e recusa passar de 200 MB com `413 export_too_large`. Mídia ausente
vira aviso `missing_media` e não impede o restante. As rotas exigem Bearer,
rate limit de 6/min e nunca incluem o `editToken`. `/lab/export` inspeciona o
manifesto, baixa o ZIP e abre as duas versões de impressão.

## Confiança, denúncia e retenção (Etapa 13)

**Denúncia sem cadastro.** Quem recebeu um link pode abrir
`/a/<token>/denunciar` ou usar o link no rodapé do livro. A denúncia exige um
motivo (`PRIVACY`, `HARASSMENT`, `COPYRIGHT` ou `OTHER`), aceita até 2.000
caracteres e devolve um protocolo. Não guardamos nome, e-mail, telefone, IP nem
user-agent de quem denuncia; a auditoria registra apenas motivo, status e ids.
O limite é de 5 denúncias por hora por IP.

**Fila do criador.** No passo de revisão do `/criar` e em `/lab/trust`, o
criador vê as denúncias e pode marcar em análise, resolver, arquivar ou
**resolver e despublicar**. Resolver significa que a providência foi tomada; o
livro continua no ar a menos que a despublicação seja escolhida. Denúncia
encerrada não reabre — uma nova ocorrência exige nova denúncia. Toda transição
grava auditoria.

| Método | Rota                                   | O que faz                                |
| ------ | -------------------------------------- | ---------------------------------------- |
| POST   | `/api/v1/publications/:token/report`   | denúncia anônima (201 com protocolo)     |
| GET    | `/api/v1/albums/:id/reports`           | fila com contagens por status            |
| PATCH  | `/api/v1/albums/:id/reports/:reportId` | análise, resolução, arquivo, despublicar |
| GET    | `/api/v1/albums/:id/audit`             | eventos do álbum, sem dados sensíveis    |
| POST   | `/api/v1/albums/:id/purge`             | exclusão definitiva com `confirmSlug`    |

**Retenção.** Os prazos padrão ficam em `.env`:

| Variável                | Padrão | O que alcança                               |
| ----------------------- | ------ | ------------------------------------------- |
| `RETENTION_ALBUM_DAYS`  | 30     | álbum `DELETED` e toda a mídia associada    |
| `RETENTION_ASSET_HOURS` | 24     | asset pendente/falho ou sem álbum           |
| `RETENTION_DRAFT_DAYS`  | 30     | rascunho por cookie vencido                 |
| `RETENTION_REPORT_DAYS` | 180    | denúncia encerrada (`ACTIONED`/`DISMISSED`) |

`GET /api/v1/maintenance/retention` mostra o plano sem apagar nada;
`POST` com `{"dryRun":true}` simula e `{"dryRun":false}` executa. A rotina é
idempotente, apaga banco e storage e transforma falha de storage em `warning`
sem interromper o restante. Agende diariamente conforme
`docs/operations.md`.

**Exclusão definitiva.** O criador pode apagar o álbum na hora digitando o slug
como confirmação. A operação remove banco, originais, variantes e clipes; a
auditoria sobrevive com slug, data e contagem, sem o conteúdo. A exclusão normal
(criador remove → `DELETED`) só chega ao purge depois da janela de retenção.

**Segurança.** `src/lib/security.ts` monta a CSP e os cabeçalhos aplicados em
`next.config.ts`: `frame-ancestors 'none'`, `object-src 'none'`,
`form-action 'self'`, HSTS em produção, `nosniff`, Permissions-Policy e COOP.
`/a/*` recebe `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex` e
`Cache-Control: private, no-store`. O corpo JSON é limitado a 256 KB, os schemas
são Zod estritos e tokens inválidos devolvem sempre o mesmo 404.

**Observabilidade e backup.** `GET /api/v1/maintenance/observability` devolve
contagens de álbuns/denúncias, uptime, retenção configurada e auditoria recente,
sem segredos. `docs/operations.md` descreve alertas, cron de retenção, backup de
Postgres + storage (`scripts/backup.sh` / `.ps1`) e ensaio de restauração. Os
scripts não fazem upload remoto nem criptografia: isso fica para o provedor.

**Transparência.** `/confianca` explica privacidade, uso de IA, denúncia,
retenção, limites e o que ainda não existe. A página é pública e indexável; as
páginas de livro continuam `noindex`. Não há moderação humana externa, SLA nem
recuperação de conta nesta versão.

## Uso e onboarding (Etapa 14)

A **landing** `/` apresenta o produto, os sete passos, os seis temas, a política
de confiança e as perguntas frequentes. Ela é indexável; as páginas de livro,
o wizard e os laboratórios continuam `noindex`. O `robots.txt` libera apenas
`/`, `/como-funciona` e `/confianca`.

O **guia público** `/como-funciona` explica cada passo, o que bloqueia a
conclusão, o que acontece depois de publicar e os problemas comuns. A mesma
orientação está em `docs/guia-do-criador.md`, para leitura offline ou no
repositório. O wizard começa com um link para o guia e mantém a retomada pelo
link de edição.

O fluxo completo é: abrir `/criar` → preencher os sete passos → aplicar a
composição → concluir → publicar. A conclusão não publica; publicar é um gesto
separado e devolve o link/QR uma única vez.

## Deploy (Etapa 14)

`docs/deploy.md` descreve duas opções: **Docker Compose de produção**
(`docker-compose.prod.yml`, com Postgres/Redis/MinIO sem portas públicas) e
**Node standalone** atrás de um proxy com TLS. O documento cobre variáveis,
migrações, CORS do storage, healthchecks, smoke pós-deploy, retenção, backup,
rollback e checklist de segurança.

`docker-compose.prod.yml` é uma referência, não um ambiente validado: exige
`.env.production`, os segredos de infraestrutura exportados e um hostname
público para a mídia (`S3_PUBLIC_ENDPOINT`). O app escuta em
`127.0.0.1:3000`; o proxy reverso termina o TLS. A fila de mídia é em memória,
então rode **uma réplica** até trocar por um worker compartilhado.

## Decisões

Leia `docs/adr/` antes de mudar algo estrutural:

1. Monólito modular em Next.js 15 + Postgres
2. Identidade por tokens opacos, sem contas
3. Mídia assíncrona, derivativos imutáveis, EXIF zero
4. Modelo de domínio derivado das etapas

## Estado

Etapas 0 a 14 concluídas no código, com `npm run verify` verde: 297 testes
passaram, 2 foram pulados, cobertura de 93,76% em statements/lines, 82,54% em
branches e build com 64 rotas. O CI do GitHub Actions passou nos jobs `verify` e
`docker`; `docker compose up` local, integração com Postgres/S3 reais e backup
real ainda não foram executados nesta máquina (sem Docker e sem serviços
reais). O QA de navegador fechou as quatro páginas públicas em 100/100/100 no
Lighthouse. Ver `PLAN.md`, `docs/reports/`,
`docs/operations.md` e `docs/deploy.md`.
