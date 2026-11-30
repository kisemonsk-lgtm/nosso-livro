# Relatório — Etapa 14 — Lançamento

**Data:** 2026-11-30
**Status:** concluída no código, nos testes locais, no build, no smoke HTTP, na
auditoria de acessibilidade com Lighthouse e no CI do GitHub Actions. Deploy
real, impressão e QA com leitor de tela continuam pendentes.

## O que funciona

- **Landing pública `/`.** Apresenta a proposta, o que entra no livro, os sete
  passos, os seis temas, a política de confiança, perguntas frequentes e
  chamadas para `/criar` e `/como-funciona`. A página é `index, follow`, tem
  metadados Open Graph em português e não usa rastreadores de terceiros.
- **Guia público `/como-funciona`.** Explica o que preparar antes de começar,
  cada um dos sete passos, o critério de avanço, o que acontece depois de
  publicar, o que fica guardado e os problemas mais comuns. Também é
  `index, follow`.
- **Onboarding do wizard.** A tela inicial de `/criar` aponta para o guia e
  mantém a retomada pelo link de edição. A landing, o guia e o wizard formam o
  caminho de entrada sem conta.
- **Guia offline.** `docs/guia-do-criador.md` repete a orientação em Markdown:
  link de edição, sete passos, publicação, impressão/PDF, ZIP, denúncia,
  retenção e exclusão. O TTL público documentado é de **365 dias**, igual ao
  padrão de `PUBLIC_TOKEN_TTL_DAYS`.
- **Deploy de referência.** `docs/deploy.md` cobre arquitetura, variáveis,
  Docker Compose de produção, Node standalone, proxy/TLS, CORS do storage,
  healthchecks, ordem de deploy, rollback, observabilidade, retenção, backup,
  smoke pós-deploy e checklist de segurança.
- **`docker-compose.prod.yml`.** Sobe Postgres, Redis, MinIO, migrador e app
  sem publicar banco, Redis ou MinIO. O app escuta em `127.0.0.1:3000`, tem
  healthcheck, `no-new-privileges`, `cap_drop: ALL`, limites de log e exige
  segredos por variável de ambiente. É uma referência auditável, não um
  ambiente executado nesta máquina.
- **`robots.txt`.** Libera `/`, `/como-funciona` e `/confianca`; bloqueia
  `/a/`, `/api/`, `/criar`, `/imprimir`, `/lab/`, `/ready` e `/health`. As
  páginas de livro continuam `noindex` por cabeçalho, além do `robots`.
- **Consistência de documentação.** README, PLAN, relatório da Etapa 11,
  `.env.example` e guias usam o mesmo TTL de 365 dias; a numeração de rotas,
  testes e cobertura foi atualizada para o build final.
- **Acessibilidade corrigida no QA.** O `code` do guia passou de `--muted` para
  `--ink` sobre `--paper-deep` (contraste acima de 4,5:1) e a tela inicial do
  wizard ganhou o landmark `<main>`. As quatro páginas públicas ficaram em
  **100/100/100** no Lighthouse, sem erros de console.
- **Testes de lançamento.** `tests/launch.test.ts` cobre o `robots.txt`, a
  ausência de portas públicas no Compose de produção, a existência/conteúdo dos
  guias de criador e de deploy e a ausência de BOM nas migrações SQL.
- **Migração do zero.** A primeira execução do CI revelou um BOM no início de
  `20261129000000_init/migration.sql`; o arquivo foi regravado em UTF-8 sem BOM
  e o teste de regressão impede que o problema volte.
- **CI verde.** O workflow `CI` passou com os jobs `verify` (migração do zero,
  lint, tipos, testes com cobertura e build) e `docker` (build da imagem), no
  run `46460712008`. A primeira execução falhou justamente no BOM da migração
  inicial; depois da correção, a segunda execução passou.

## Números

| Métrica                       | Resultado                          |
| ----------------------------- | ---------------------------------- |
| Testes                        | 297 passed, 2 skipped              |
| Arquivos de teste             | 38 passed, 1 skipped               |
| Testes novos                  | 4                                  |
| Cobertura de statements/lines | 93,76%                             |
| Cobertura de branches         | 82,54%                             |
| Cobertura de funções          | 90,97%                             |
| Rotas no build                | 64                                 |
| `npm run verify`              | verde (lint, tipos, testes, build) |
| `npm run format:check`        | verde                              |

Os dois testes pulados continuam sendo os de integração que dependem de
`TEST_DATABASE_URL`/serviços reais. A cobertura inclui os quatro testes novos de
lançamento.

## Lighthouse e QA de navegador

Build de produção em `:3016`, Chromium do aplicativo, Lighthouse 12:

| Página           | Acessibilidade | Boas práticas | SEO | Erros de console |
| ---------------- | -------------- | ------------- | --- | ---------------- |
| `/`              | 100            | 100           | 100 | 0                |
| `/como-funciona` | 100            | 100           | 100 | 0                |
| `/confianca`     | 100            | 100           | 100 | 0                |
| `/criar`         | 100            | 100           | 100 | 0                |

O QA confirmou o landmark `main` no wizard e o contraste corrigido no guia. Não
foi possível capturar screenshots: a ferramenta exige uma janela de desktop
visível nesta máquina. A árvore de acessibilidade e os relatórios do Lighthouse
foram gerados normalmente.

## Smoke HTTP do build de produção

Servidor em `:3016`, sem `MAINTENANCE_SECRET`:

| Rota                            | Resultado                  |
| ------------------------------- | -------------------------- |
| `/`                             | 200                        |
| `/como-funciona`                | 200                        |
| `/confianca`                    | 200                        |
| `/criar`                        | 200                        |
| `/lab/trust`                    | 200                        |
| `/api/openapi.json`             | 200                        |
| `/robots.txt`                   | 200                        |
| `/health`                       | 200                        |
| `/ready`                        | 503                        |
| `/api/v1/maintenance/retention` | 503 `maintenance_disabled` |
| `/a/pub_teste`                  | 500 local                  |
| `/a/pub_teste/denunciar`        | 500 local                  |

As páginas públicas responderam `robots: index, follow`. O livro público
respondeu com `Referrer-Policy: no-referrer`,
`X-Robots-Tag: noindex, nofollow, noarchive` e
`Cache-Control: private, no-store, max-age=0`.

Os `500` em `/a/*` são o mesmo limite local das etapas anteriores: o Postgres
aceita conexão, mas o schema/migrações não estão aplicados. O roteamento, o gate
de manutenção e os cabeçalhos responderam como esperado.

## Pendente

| Item                                   | Motivo                     | Como validar                                                  |
| -------------------------------------- | -------------------------- | ------------------------------------------------------------- |
| Deploy real com Docker/Postgres/S3     | sem Docker nesta máquina   | executar `docker-compose.prod.yml` em host de teste           |
| Smoke pós-deploy com dados reais       | depende da infraestrutura  | seguir a seção 8 de `docs/deploy.md`                          |
| Impressão/PDF e fidelidade dos spreads | sem impressora             | imprimir uma página por spread e conferir cores/margens       |
| QA visual, teclado e leitor de tela    | browser sem janela visível | percorrer landing, guia, wizard e livro com NVDA/VoiceOver    |
| Backup e restauração reais             | sem `pg_dump`/bucket real  | rodar `scripts/backup.*`, restaurar em instância vazia        |
| Alertas de observabilidade             | sem provedor de deploy     | ligar `/api/v1/maintenance/observability` ao monitoramento    |
| Nonce de CSP e fila distribuída        | evolução pós-lançamento    | remover `unsafe-inline` e trocar a fila em memória por worker |

## Riscos e decisões

1. **A landing é pública; o livro não.** O produto precisa ser encontrável, mas
   cada livro continua protegido por token opaco, `noindex` e `no-referrer`.
   Indexar o livro seria uma falha de privacidade, não uma feature de SEO.
2. **O Compose de produção é referência, não garantia.** Ele foi escrito para
   ser auditável e para não expor serviços internos, mas nenhuma linha foi
   executada com Docker nesta máquina. O primeiro deploy precisa tratar o
   arquivo como código não validado.
3. **Uma réplica do app.** A fila de mídia é em memória; escalar
   horizontalmente antes de trocar a fila pode deixar uploads presos no
   processo errado. O deploy documenta a restrição, mas não a impede.
4. **O link de edição continua sendo a única chave.** O guia reforça que não há
   recuperação. Perder o link significa perder a edição, mesmo que o livro
   publicado continue legível.
5. **O PDF é do navegador.** A impressão usa o mesmo `SpreadCanvas`, mas a
   fidelidade final depende do driver da impressora e das fontes instaladas.
   Não há geração de PDF no servidor.
6. **O CI passou, mas não é um deploy.** O job `docker` constrói a imagem e o
   `verify` roda contra Postgres/Redis de serviço; nenhum dos dois sobe o
   Compose de produção, usa S3 real ou exercita impressão. “Verde” no GitHub
   significa build e testes, não um ambiente em produção.
7. **Sem moderação central.** A denúncia vai para o criador. O lançamento não
   cria SLA, painel administrativo global nem recuperação de conta.
8. **Documentação é parte do produto.** Landing, guia público, guia offline e
   runbook descrevem o mesmo fluxo; divergências futuras precisam ser corrigidas
   nos três lugares, não só no README.

## Publicação

O repositório está publicado em
<https://github.com/kisemonsk-lgtm/nosso-livro> com o histórico completo das
etapas. O workflow `CI` passou no run `46460712008` (`verify` e `docker`). Como
o deploy real depende de infraestrutura e segredos, a publicação do código não
equivale a um ambiente em produção.
