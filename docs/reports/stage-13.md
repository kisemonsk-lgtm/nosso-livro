# Relatório — Etapa 13 — Confiança

**Data:** 2026-11-30
**Status:** concluída no código, nos testes locais, no build e no smoke HTTP das
páginas e dos gates de manutenção. Retenção/purga com dados reais, backup,
restauração e moderação externa continuam pendentes.

## O que funciona

- **Denúncia anônima de livro publicado.** `POST
/api/v1/publications/:token/report` aceita um motivo (`PRIVACY`,
  `HARASSMENT`, `COPYRIGHT`, `OTHER`) e até 2.000 caracteres de descrição.
  Devolve `201` com protocolo e status `OPEN`. O token inválido, expirado ou
  despublicado devolve o mesmo `404` de qualquer leitura pública. O limite é de
  5 denúncias por hora por IP.
- **Nenhum dado de quem denuncia.** O schema não tem nome, e-mail ou IP do
  denunciante; a auditoria grava só `reason`, `status` e ids. O texto da
  denúncia fica visível para o criador, mas não entra na auditoria.
- **Fila do criador.** O passo de revisão do `/criar` ganhou o painel
  “Denúncias”, e `/lab/trust` repete o fluxo com o JSON bruto. O criador pode
  marcar em análise, resolver, arquivar ou **resolver e despublicar**. A
  denúncia encerrada não reabre; o status repetido é idempotente e transições
  inválidas devolvem `409 report_already_resolved` ou
  `invalid_report_transition`.
- **Resolver + despublicar.** A resolução é gravada antes da despublicação. Se
  a despublicação falhar, a denúncia continua registrada e o criador pode
  repetir; o livro não sai do ar por uma transição inválida.
- **Formulário público.** `/a/[token]/denunciar` mostra o título do livro,
  motivo, descrição, contador de caracteres, aviso de anonimato e protocolo
  depois do envio. A página é `noindex`, `no-referrer` e `no-store` como o
  restante de `/a/*`.
- **Retenção configurável.** `RETENTION_ALBUM_DAYS` (30),
  `RETENTION_ASSET_HOURS` (24), `RETENTION_DRAFT_DAYS` (30) e
  `RETENTION_REPORT_DAYS` (180) alimentam um plano que lista álbuns `DELETED`,
  assets pendentes/falhos/sem álbum, rascunhos vencidos e denúncias encerradas.
- **Plano, simulação e execução.** `GET /api/v1/maintenance/retention` só lê;
  `POST` com `{"dryRun":true}` simula; `{"dryRun":false}` apaga. A execução é
  idempotente, remove banco e objetos de storage, audita `album.purge`,
  `asset.purge` e `retention.run` e devolve `warnings` quando o storage recusa
  um objeto sem interromper o restante.
- **Exclusão definitiva.** `POST /api/v1/albums/:id/purge` exige o slug exato
  em `confirmSlug`. Apaga originais, variantes, clipes e o registro do álbum; a
  auditoria sobrevive com `albumId: null`, slug, data e contagem de objetos.
  Excluir normalmente (`DELETE`) limpa o token público e o `publishedAt` na
  hora, mesmo antes da purga.
- **Cabeçalhos de segurança.** `src/lib/security.ts` gera CSP, HSTS (produção),
  `X-Content-Type-Options`, `X-Frame-Options: DENY`, Permissions-Policy, COOP,
  CORP e `X-Permitted-Cross-Domain-Policies`. A CSP bloqueia `object`, frames e
  formulários externos; mídia aceita o próprio site e o endpoint S3. `/a/*`
  recebe `no-referrer`, `noindex` e `private, no-store`; `/api/*` recebe
  `no-store`.
- **Gate de manutenção.** As rotas `/api/v1/maintenance/*` exigem
  `x-maintenance-key` igual a `MAINTENANCE_SECRET`. Sem o segredo configurado,
  devolvem `503 maintenance_disabled`; com chave errada ou ausente, o mesmo
  `404 not_found` de token inválido. O limite é de 30 requisições por minuto.
- **Observabilidade e auditoria.** `GET /api/v1/maintenance/observability`
  devolve uptime, ambiente, retenção configurada, contagens de álbuns e
  denúncias por status, total de eventos e o último evento. `GET
/api/v1/albums/:id/audit` lista os eventos do álbum com Bearer, sem segredos.
- **Transparência.** `/confianca` explica privacidade, tokens, mídia assinada,
  ausência de EXIF, IA com aviso, denúncia, retenção, exclusão, segurança e os
  limites conhecidos. A página é indexável; os livros continuam `noindex`.
- **Backup e operação.** `docs/operations.md` traz cron de retenção, leitura de
  observabilidade, backup de Postgres + storage, ensaio de restauração e
  respostas a incidentes de conteúdo/link. `scripts/backup.sh` e
  `scripts/backup.ps1` automatizam o dump e o espelho do bucket, com falha
  explícita quando `pg_dump` não existe.
- **OpenAPI.** Nova tag `Confiança` e os caminhos de denúncia, fila, auditoria,
  purge, retenção e observabilidade, incluindo o header `x-maintenance-key` e
  os erros 404/409/422/503.

## Números

| Métrica                       | Resultado                          |
| ----------------------------- | ---------------------------------- |
| Testes                        | 293 passed, 2 skipped              |
| Arquivos de teste             | 37 passed, 1 skipped               |
| Testes novos                  | 22                                 |
| Cobertura de statements/lines | 93,79%                             |
| Cobertura de branches         | 82,54%                             |
| Cobertura de funções          | 90,97%                             |
| Rotas no build                | 63                                 |
| `npm run verify`              | verde (lint, tipos, testes, build) |

Os 22 testes novos cobrem denúncia (7), retenção (5), observabilidade (3),
cabeçalhos de segurança (4), gate de manutenção (1), OpenAPI (1) e resolução
leve do token público (1).

## Smoke HTTP do build de produção

Servidor em `:3013` sem `MAINTENANCE_SECRET`:

| Rota                            | Resultado                  |
| ------------------------------- | -------------------------- |
| `/`                             | 200                        |
| `/confianca`                    | 200                        |
| `/criar`                        | 200                        |
| `/lab/trust`                    | 200                        |
| `/api/openapi.json`             | 200                        |
| `/health`                       | 200                        |
| `/ready`                        | 503                        |
| `/api/v1/maintenance/retention` | 503 `maintenance_disabled` |
| `/a/pub_teste`                  | 500 local                  |
| `/a/pub_teste/denunciar`        | 500 local                  |
| `/a/pub_teste/imprimir`         | 500 local                  |

Servidor em `:3014` com `MAINTENANCE_SECRET`:

| Requisição                       | Resultado                        |
| -------------------------------- | -------------------------------- |
| manutenção sem chave             | 404 `not_found`                  |
| manutenção com chave errada      | 404 `not_found`                  |
| manutenção com chave correta     | 500 local (Postgres sem tabelas) |
| observabilidade com chave errada | 404 `not_found`                  |

Cabeçalhos conferidos na resposta real: CSP, `nosniff`, `Referrer-Policy`,
`X-Frame-Options`, Permissions-Policy, COOP e HSTS em `/confianca`;
`Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow, noarchive` e
`Cache-Control: private, no-store, max-age=0` em `/a/*`.

Os `500` em `/a/*` e na manutenção autenticada são o mesmo limite local das
etapas anteriores: o Postgres aceita conexão, mas o schema/migrações não estão
aplicados (`P2021`/`prisma.*` sem tabela). O roteamento e os gates responderam
como esperado.

## Pendente

| Item                                    | Motivo                      | Como validar                                                   |
| --------------------------------------- | --------------------------- | -------------------------------------------------------------- |
| Denúncia com livro e mídia reais        | Postgres/S3 locais ausentes | publicar, denunciar em `/a/<token>/denunciar`, ver fila        |
| Resolver + despublicar de ponta a ponta | depende do banco            | denunciar, resolver, abrir o link antigo e confirmar 404       |
| Retenção e purge reais                  | depende do banco/storage    | criar álbum, apagar, avançar data e rodar dry-run/execução     |
| Backup e restauração                    | sem `pg_dump`/bucket real   | rodar os scripts, restaurar em instância vazia e abrir o livro |
| Moderação humana externa                | fora do escopo              | decisão de produto; a fila é do criador                        |
| CSP com nonce                           | bootstrap do Next           | reavaliar `unsafe-inline` no lançamento                        |
| QA visual, teclado e leitor de tela     | browser/leitor ausentes     | percorrer `/confianca`, `/lab/trust` e o formulário público    |
| Alertas reais de observabilidade        | sem provedor de deploy      | ligar o snapshot ao monitoramento e testar os limites          |

## Riscos e decisões

1. **A moderação é do criador, não da plataforma.** Isso mantém o produto sem
   conta e sem painel administrativo, mas não atende a uma obrigação de
   moderação centralizada. Se o produto crescer, será preciso um canal externo
   com SLA e uma política de escalonamento — hoje ele não existe.
2. **Denúncia não guarda identidade.** É deliberado para privacidade, mas impede
   contato com quem denunciou e acompanhamento público. O protocolo serve só
   para referência; não há consulta de status.
3. **Resolver não despublica por padrão.** O criador pode corrigir a página e
   manter o livro no ar. O botão “Resolver e despublicar” é explícito para não
   derrubar um livro por engano.
4. **Purga é imediata e irreversível.** A confirmação pelo slug reduz clique
   acidental, mas não há lixeira. A auditoria preserva o suficiente para
   explicar o que foi apagado, sem manter o conteúdo.
5. **Falha de storage não bloqueia a limpeza do banco.** A linha sai e o objeto
   pode ficar órfão; o `warning` e a próxima execução são a rede de segurança.
   Um objeto órfão no bucket continua sendo um risco de custo/privacidade até
   ser removido manualmente.
6. **A retenção depende de agendamento externo.** Não há worker/cron embutido.
   Sem o cron do runbook, nada expira. O dry-run e a auditoria tornam a rotina
   observável, mas não substituem o agendador.
7. **`MAINTENANCE_SECRET` é uma credencial estática.** A ausência desabilita as
   rotas, o que é seguro por padrão; a rotação exige reiniciar/redeployar e não
   há múltiplas chaves. Para produção, o segredo deve viver no cofre do provedor.
8. **CSP com `unsafe-inline`.** O bootstrap do Next atual injeta script inline;
   remover o `unsafe-inline` exige nonce/hash e teste de hidratação. A política
   já bloqueia frames, objetos e formulários externos.
9. **`/a/*` não é cacheável.** O `no-store` protege URLs assinadas e tokens, mas
   aumenta a carga no servidor. Para um livro muito lido, será preciso avaliar
   cache por token com invalidação na rotação.
10. **Observabilidade é um snapshot puxado.** Não há métricas contínuas,
    tracing ou alerta embutido. O runbook assume que o provedor de deploy raspa
    o endpoint e dispara os alertas.
11. **Backup sem criptografia própria.** Os scripts só copiam; a criptografia
    em repouso, a retenção e o teste de restauração ficam com o operador. Um
    dump não testado não é um backup.
12. **Ainda sem dados reais nesta máquina.** O schema não está migrado no
    Postgres local e não há MinIO; por isso os fluxos de confiança foram
    validados por testes de serviço e pelo smoke de páginas/gates, não por uma
    denúncia real de ponta a ponta.
