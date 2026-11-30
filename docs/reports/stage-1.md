# Relatório — Etapa 1 · Núcleo e tokens

**Data:** 2026-11-29
**Status:** concluída no código e nos testes locais; integração real bloqueada.

## O que funciona

- `npm run verify` verde: ESLint, `tsc`, 93 testes, cobertura 92,17% de
  statements / 83,67% de branches em `src/server`, build de produção.
- Ciclo completo nos serviços: criar → editar → publicar → despublicar →
  apagar, com auditoria em todas as mutações.
- `editToken` e `publicToken` de 32 bytes, exibidos uma única vez; banco guarda
  argon2id + blind index HMAC para busca.
- 404 idêntico para token errado, vazio, expirado, de álbum apagado ou de álbum
  inexistente — mesma mensagem, mesmo status, custo argon2 descartável.
- Rascunho em cookie `httpOnly` com revisão otimista (409 em conflito de aba).
- Rate limit Redis (Lua, janela fixa) com fallback em memória se o Redis cair.
- Idempotência com `Idempotency-Key`: replay devolve o mesmo corpo; concorrência
  devolve 409; falha libera a chave.
- OpenAPI 3.1 com 13 paths e dois esquemas de segurança, servido em
  `/api/openapi.json` — smoke test HTTP 200, 53 KB.
- Isolamento entre álbuns: id de pessoa/spread/carta de outro álbum devolve 404.

## Pendente (bloqueado pelo ambiente)

| Item                        | Motivo              | Como validar                                     |
| --------------------------- | ------------------- | ------------------------------------------------ |
| Integração Prisma/Postgres  | sem Postgres local  | `TEST_DATABASE_URL=... npm run test:integration` |
| Rate limit com Redis real   | sem Redis local     | `docker compose up -d redis` e teste manual      |
| HTTP real de criação/edição | depende de banco    | subir Compose e rodar o fluxo com `curl`         |
| CI verde                    | sem git/repositório | push para GitHub                                 |

Os 2 testes de integração estão escritos em
`tests/integration/prisma-store.test.ts` e são pulados automaticamente quando
`TEST_DATABASE_URL` não existe. No CI, a variável aponta para o serviço Postgres
e a migração roda antes.

## Riscos e decisões

1. **Blind index.** Argon2 não é pesquisável; por isso cada token tem um
   `lookupHash` HMAC-SHA256 com `APP_SECRET`, indexado e único. O argon2 continua
   sendo a verificação final. Vazamento do banco sem `APP_SECRET` não permite
   testar tokens offline.
2. **Tokens não são recuperáveis.** Publicar devolve o link uma vez. Se o
   criador perder, o link não volta; a UI da Etapa 10 precisa guardar no
   rascunho e oferecer cópia/QR.
3. **Cobertura exclui adaptadores de infraestrutura** (`store-prisma.ts`,
   `db.ts`, `redis.ts`) porque dependem de serviços reais. A regra de negócio
   está acima de 90%.
4. **Rate limit fixo, não deslizante.** Simples e suficiente para a Etapa 1; se
   abuso real aparecer, trocar por janela deslizante no Redis.
5. **`Idempotency-Key` é escopada por rascunho ou IP.** Evita que duas pessoas
   colidam na mesma chave e recebam o álbum uma da outra.

## Próximo passo

Etapa 2 — mídia. O schema `Asset`/`AssetVariant` já existe; falta o pipeline
presign → commit → worker Sharp → variantes, com remoção de EXIF e áudio
normalizado.
