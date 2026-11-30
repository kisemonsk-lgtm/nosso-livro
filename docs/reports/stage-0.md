# Relatório — Etapa 0 · Fundação

**Data:** 2026-11-29
**Status:** concluída no código; duas verificações bloqueadas pelo ambiente.

## O que funciona

- `npm run verify` verde: ESLint, `tsc --noEmit`, 9 testes Vitest, `next build`.
- `/health` responde `200` com versão, uptime e timestamp (smoke test no build
  standalone, porta 3100).
- `/ready` responde `503` com `{ postgres: fail, redis: fail, storage: skip }`
  quando as dependências não existem — comportamento correto, sem pendurar.
- `prisma validate` passa; schema com 15 modelos e 8 enums.
- Migração inicial gerada a partir do schema (`prisma migrate diff`), 395 linhas
  de SQL, com `migration_lock.toml`.
- Seed idempotente (álbum demo, pessoas, capítulo, spread, carta, trilha).
- Docker Compose com app, Postgres, Redis, MinIO, inicialização de bucket e
  serviço de migração com `service_completed_successfully`.
- Dockerfile multi-stage com alvo `migrator` separado do runtime standalone.
- CI com serviços Postgres/Redis, migração do zero, lint, tipos, testes, build e
  build da imagem.
- `/health` e `/ready` cobertos por testes (incluindo timeout duro).
- `.env.example` completo, `README` com 7 comandos, `PLAN.md` e 4 ADRs.

## Pendente (bloqueado pelo ambiente)

| Item                               | Motivo                                | Como validar                                      |
| ---------------------------------- | ------------------------------------- | ------------------------------------------------- |
| `docker compose up`                | Docker não instalado                  | `docker compose up --build` em máquina com Docker |
| Migração aplicada em Postgres real | sem Postgres local                    | `npm run db:deploy` com banco de pé               |
| CI verde                           | repositório ainda não existe, sem git | `git init`, push, Actions                         |
| Seed executado                     | depende do banco                      | `npm run db:seed`                                 |

## Riscos conhecidos

1. **Prisma 6.19 avisa** que `package.json#prisma` será removido no Prisma 7.
   Migrar para `prisma.config.ts` antes de subir a major.
2. **Node local 26 vs. Node 22 no Docker/CI.** O build passa no 26; a imagem
   fixa 22 (LTS). Manter as duas versões verdes até decidir a versão de produção.
3. **MinIO healthcheck** usa `curl` dentro da imagem oficial. Se a imagem mudar
   a base, trocar por `mc ready` com alias configurado.
4. **Coverage de `src/lib` em 61%**: `db.ts` e `redis.ts` só são exercitados com
   dependências reais. A meta de 80% da Etapa 1 é para `src/server`, com banco.
5. **Schema derivado, não especificado.** Se a spec mestre divergir, os pontos
   estão listados em `PLAN.md` e no ADR 0004.

## Próximo passo

Etapa 1 — núcleo e tokens. Escopo congelado em `PLAN.md`. A implementação vai
depender de um Postgres acessível para os testes de integração; sem ele, os
testes de integração ficam explicitamente pulados e o relatório dirá isso.
