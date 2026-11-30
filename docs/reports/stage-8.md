# Relatório — Etapa 8 — Retrospectiva

**Data:** 2026-11-29
**Status:** concluída no código, nos testes locais e no smoke HTTP; integração
real com Postgres/S3 e QA visual continuam pendentes.

## O que funciona

- `buildRetrospective` monta a retrospectiva só com o que já existe: fotos
  `READY` agrupadas pelo mês de envio, cartas e músicas pela data de criação, a
  criação do álbum e a publicação quando houve. Nada é inventado.
- Estatísticas: fotos, cartas, músicas, pessoas, palavras, meses cobertos,
  primeira e última memória. O resumo em pt-BR é determinístico e cita o
  intervalo, as pessoas e as palavras guardadas.
- Linha do tempo ordenada por data; empates usam o tipo (álbum, foto, carta,
  música, publicação) e o id. Os rótulos de data e de período são formatados em
  pt-BR.
- Destaques: primeira foto, última foto e carta mais longa. Avisos explícitos:
  `empty_album`, `no_photos`, `single_month` e `missing_media`.
- `RetrospectiveService` autentica por `editToken`, carrega assets, cartas,
  faixas e pessoas em paralelo e assina a variante WebP perto de 1280 px de cada
  foto. Foto sem variante ou com falha de assinatura vira `missing_media` sem
  derrubar a resposta.
- `GET /api/v1/albums/:id/retrospective` responde com rate limit, Bearer,
  validação de erro e documentação OpenAPI na tag `Retrospectiva`.
- A composição aceita `retrospective: true` e insere, antes do fechamento:
  capítulo `l25`, resumo em `l13` e uma sequência de `l22` com data, título,
  texto e foto. O fechamento continua sendo `l34`.
- A retrospectiva reserva as fotos **depois** da abertura e da trilha: a
  primeira foto continua abrindo o livro. Se a foto principal de um mês já foi
  usada, a composição tenta outra foto do mesmo grupo (`photoIds`).
- A repetição intencional de `l22` na linha do tempo não dispara o aviso
  `adjacent_repeat`.
- `BookService` aceita `retrospective` na prévia e na aplicação, persiste
  `data.retrospective` em cada spread, expõe `BookView.retrospective`,
  `BookStats.retrospective` e `BookCreated.retrospective`. O modo salvo lê o
  marcador e mantém a retrospectiva visível.
- `GET /api/v1/albums/:id/book?retrospective=1` habilita a prévia com
  retrospectiva; `POST .../book/compose` aceita `retrospective: true` no corpo.
- `/lab/retrospective` mostra resumo, estatísticas, avisos, linha do tempo com
  miniaturas e destaques. `/lab/book` ganhou o checkbox "Incluir retrospectiva",
  uma dica sobre `replace`, o contador de spreads de retrospectiva e o painel de
  resumo.
- Smoke HTTP no build de produção: `/lab/retrospective` responde 200,
  `/api/openapi.json` lista `/api/v1/albums/{id}/retrospective` e publica a tag
  `Retrospectiva`.

## Números

| Métrica                       | Resultado             |
| ----------------------------- | --------------------- |
| Testes                        | 224 passed, 2 skipped |
| Arquivos de teste             | 28 passed, 1 skipped  |
| Testes novos da retrospectiva | 10                    |
| Cobertura de statements/lines | 93,70%                |
| Cobertura de branches         | 82,96%                |
| Cobertura de funções          | 89,89%                |
| `retrospective.ts`            | 93,85% statements     |
| `retrospective-service.ts`    | 96,20% statements     |
| `book-service.ts`             | 98,18% statements     |
| `compose.ts`                  | 97,43% statements     |
| Rotas no build                | 36                    |

`npm run verify` (lint + typecheck + cobertura + build) passou depois das
últimas correções. Os dois testes pulados são os de integração com Postgres.

## Pendente

| Item                                        | Motivo                 | Como validar                                                |
| ------------------------------------------- | ---------------------- | ----------------------------------------------------------- |
| Integração real com Postgres/S3             | sem Docker local       | subir o Compose, aplicar migrações e gerar a retrospectiva  |
| Aplicar a migração da Etapa 7               | sem Postgres local     | `npm run db:deploy` no Compose/CI                           |
| QA visual e de leitor de tela               | browser desconectado   | navegar por `/lab/retrospective` e `/lab/book` no teclado   |
| Datas refletem envio/criação, não a captura | EXIF removido por LGPD | decisão de produto: permitir data manual por foto/memória   |
| Retrospectiva em livro já salvo             | prévia lê o modo salvo | marcar "Substituir spreads existentes" ao aplicar           |
| Retrospectiva na página pública             | Etapa 11               | link público com URLs renovadas e leitura sem editToken     |
| Resumo escrito por IA                       | Etapa 9                | usar o resumo determinístico como base e revisar a sugestão |

## Riscos e decisões

1. **Derivada, sem tabela nova.** A retrospectiva é recalculada a cada leitura.
   Isso evita migração e mantém a verdade no acervo, mas o custo cresce com o
   número de fotos/cartas. Se virar página pública muito acessada, o resultado
   pode ser cacheado por álbum e invalidado por mudança de conteúdo.
2. **Datas honestas, mas não históricas.** O EXIF é removido na Etapa 2, então a
   linha do tempo usa a data de envio/criação. É uma decisão de privacidade, não
   um bug; a Etapa 10 pode oferecer data manual por memória.
3. **Uma foto por spread de linha do tempo.** O `l22` comporta uma foto. Até seis
   entradas com foto são escolhidas preservando a primeira, a última e uma
   amostra regular do meio; as demais continuam no miolo do livro.
4. **Reserva tardia.** Reservar as fotos antes da abertura roubava a imagem de
   capa. A reserva agora acontece depois da abertura e da trilha, com fallback
   para outra foto do mesmo mês.
5. **Repetição intencional.** A linha do tempo repete `l22` de propósito. O
   validador de vizinhança ignora apenas spreads marcados como retrospectiva;
   repetições fora dela continuam gerando aviso.
6. **Prévia salva tem prioridade.** Como na Etapa 6, um livro com spreads salvos
   ignora a retrospectiva até ser recomposto com `replace`. O laboratório avisa
   isso explicitamente.
7. **TTL das URLs.** As miniaturas usam URLs assinadas com expiração. A
   publicação precisa renovar as URLs ou servir por CDN.
8. **Sem IA na retrospectiva.** O resumo é determinístico e auditável. A Etapa 9
   pode sugerir uma versão mais literária, mas o texto base continua sendo
   gerado sem chamada externa.

## Próximo passo

Etapa 9 — IA de escrita: sugestões de dedicatória, carta e legenda a partir do
que o criador já escreveu, com provedor abstraído, limite de uso, marcação
`aiAssisted`, revisão obrigatória e nenhum envio de PII desnecessária.
