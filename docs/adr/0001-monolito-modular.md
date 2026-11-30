# ADR 0001 — Monólito modular em Next.js 15 + Postgres

- **Status:** aceito
- **Data:** 2026-11-29

## Contexto

O produto tem três superfícies com necessidades diferentes: o wizard (muito
estado no cliente), a leitura pública do álbum (cacheável, anônima, mobile) e o
processamento pesado (mídia, PDF, vídeo). O time é pequeno e a operação precisa
caber em uma VPS ou em plano gratuito com volume.

## Decisão

Um único deploy Next.js 15 (App Router) com Route Handlers para a API, Prisma
sobre PostgreSQL e Redis para rate limit/cache. Workers de mídia e exportação
rodam como processos Node separados no mesmo repositório, compartilhando o
schema e as camadas de serviço.

Não usamos microsserviços, GraphQL nem ORM alternativo nesta fase.

## Consequências

- Um `docker compose up` sobe tudo; um `npm run verify` cobre o núcleo.
- O acoplamento é controlado por camadas (`repositories` → `services` → rotas).
- Escalar leitura é cachear HTML/JSON na CDN; escalar processamento é replicar
  workers, não o app.
- Se o wizard crescer demais, ele pode virar um bundle separado sem mudar o
  contrato da API.
