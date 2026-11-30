# Relatório — Etapa 6 — Engine do álbum

**Data:** 2026-11-29
**Status:** concluída no código e nos testes locais; integração real com
Postgres/S3 continua pendente.

## O que funciona

- `BookService.preview(albumId, editToken, { seed? })` devolve o livro para
  edição. Com spreads persistidos, lê o modo `stored`; sem spreads, compõe em
  memória (`composed`) a partir de imagens `READY` e cartas.
- `BookService.apply(albumId, editToken, { seed?, replace, maxSpreads? })`
  persiste spreads e cartas. Sem `replace`, um álbum com spreads devolve 409
  `already_composed`; com `replace`, apaga primeiro as cartas anexadas e depois
  os spreads antigos.
- Cartas de origem são vinculadas ao novo spread em vez de duplicadas. O
  colofão sem origem ganha uma carta `COLOPHON`; citações viram `QUOTE`.
- Fotos usam a variante WebP mais próxima de 1280 px; sem WebP, a maior
  variante disponível. Cada URL é assinada com o TTL do storage.
- Aviso `missing_media` quando o asset não existe, não está `READY` ou não tem
  variante. Imagens em processamento e áudios ficam fora da composição.
- Dados do spread guardam `photoIds`, `role`, `seed`, `title`, `text`, `date`,
  `quote`, `letterKind`, `letterTitle` e `letterId`; a carta fica na entidade
  `Letter` com `spreadId`.
- `GET /api/v1/albums/:id/book` e `POST /api/v1/albums/:id/book/compose` com
  Bearer, rate limit, validação Zod e documentação OpenAPI.
- `/lab/book` permite informar álbum + editToken, pré-visualizar, aplicar,
  substituir e inspecionar estatísticas, avisos e spreads.
- 14 testes cobrem variante preferida, composição, determinismo, colofão,
  aplicação, conflito, substituição, truncamento, modo armazenado, mídia
  ausente, álbum vazio e autenticação.

## Números

| Métrica                       | Resultado             |
| ----------------------------- | --------------------- |
| Testes                        | 191 passed, 2 skipped |
| Testes do livro               | 14                    |
| Cobertura de statements/lines | 92,84%                |
| Cobertura de branches         | 80,85%                |
| Rotas no build                | 30                    |

## Pendente

| Item                              | Motivo              | Como validar                               |
| --------------------------------- | ------------------- | ------------------------------------------ |
| Livro público sem editToken       | Etapa 11            | rota pública com `publicToken`             |
| Postgres/S3 reais                 | ambiente sem Docker | `docker compose up` + fluxo completo       |
| Capítulos como entidade           | modelo atual        | `chapterId` permanece nulo                 |
| Música nos spreads `l23`/`l24`    | Etapa 7             | integrar `AlbumTrack` na composição        |
| Edição manual pós-composição      | Etapa 10            | wizard/editor sobre spreads persistidos    |
| Recompõe sem perder carta editada | decisão de produto  | hoje `replace` recria a partir do conteúdo |

## Riscos e decisões

1. **Duas leituras, um contrato.** `stored` e `composed` devolvem o mesmo
   `BookView`; o cliente não precisa saber de onde veio.
2. **Substituição é destrutiva por desenho.** `replace` apaga spreads e cartas
   anexadas. Cartas soltas sobrevivem. A operação não é transacional no store
   atual; uma falha no meio exige recompõe ou restauração.
3. **Carta de origem é reaproveitada.** Isso evita duplicar o mesmo texto no
   banco. Se a carta já foi apagada junto do livro antigo, uma nova é criada.
4. **Seed fica no spread.** O primeiro spread guarda a seed para rastrear a
   composição; o modo armazenado a devolve.
5. **Sem capítulos.** O título do spread representa o capítulo visualmente; a
   entidade `Chapter` pode entrar depois sem quebrar o contrato.
6. **URLs assinadas expiram.** A prévia é para edição; a página pública da
   Etapa 11 precisa renovar URLs ou usar cache/CDN.

## Próximo passo

Etapa 7 — música: catálogo curado, seleção por álbum, trecho com crédito,
upload de áudio do criador e spreads `l23`/`l24` alimentados pela faixa.
