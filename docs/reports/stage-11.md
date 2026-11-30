# Relatório — Etapa 11 — Publicação

**Data:** 2026-11-29
**Status:** concluída no código, nos testes locais, no build e no smoke HTTP/SSR
das rotas que não dependem de banco. Postgres/S3 reais, leitura com dados
persistidos e QA visual continuam pendentes.

## O que funciona

- **Publicar a partir da revisão.** O passo de revisão do `/criar` agora tem o
  painel de publicação. Ele lê o status, publica, gera um novo link, despublica,
  copia a URL e mostra o QR Code. O botão de publicar só libera quando o wizard
  pode ser concluído e o livro tem spreads salvos.
- **Link público com token opaco.** `POST /api/v1/albums/:id/publish` continua
  devolvendo `publicToken` e `publicUrl` uma única vez. O token é persistido como
  argon2id + índice cego HMAC; o link expira em 365 dias por padrão.
- **Rotação de link.** `POST /api/v1/albums/:id/publish/rotate` gera um novo
  token e invalida o anterior imediatamente. A rotação preserva o
  `publishedAt` original, registra auditoria com `rotated: true` e devolve
  `rotated: true`. É o caminho de recuperação quando o link foi perdido.
- **Despublicar.** `POST /api/v1/albums/:id/unpublish` muda o status para
  `UNPUBLISHED`, apaga hash, lookup, validade e `publishedAt`. O conteúdo
  permanece salvo para edição. O link antigo passa a devolver o mesmo 404 dos
  tokens inválidos.
- **Página pública `/a/[token]`.** Renderizada no servidor, com o mesmo
  `SpreadCanvas` dos 34 layouts e o mesmo mapeamento de conteúdo do editor
  (`src/components/spread/book-content.ts`). Mostra título, tema, contagem de
  spreads/fotos/textos/faixas, data de publicação, spreads, áudio nativo com
  crédito e licença, créditos das pessoas, aviso de IA, link de pular para o
  livro e `robots: noindex, nofollow`. Token inválido, expirado, despublicado ou
  de álbum apagado cai no `notFound()`.
- **Livro público sem editToken.** `BookService.publicView(album)` usa os spreads
  salvos quando existem e, sem eles, compõe em memória a partir das fotos
  `READY`, cartas e trilha. A mídia é assinada no momento da leitura; o token de
  edição nunca é necessário nem exposto.
- **Aviso de IA.** `BookLetter` ganhou `aiAssisted`; as views composta e salva
  propagam a marcação da carta de origem. A página mostra um selo por spread
  assistido e um aviso geral com a contagem. O texto do aviso é único e
  explícito: “Alguns textos deste livro foram escritos com assistência de
  inteligência artificial e revisados pelo criador.”
- **API pública nova.** `GET /api/v1/publications/:token` devolve
  `{ publication }` com álbum, livro, pessoas, cartas e aviso de IA. A rota
  legada `GET /api/v1/public/:token` foi mantida para não quebrar clientes.
- **Status para o editor.** `GET /api/v1/albums/:id/publication` devolve
  `{ publication }` com `albumId`, `status`, `hasActiveLink`, `publishedAt`,
  `expiresAt`, `storedSpreads`, `people`, `letters`, `aiAssistedLetters` e
  `bookReady`.
- **QR Code local.** O painel importa `qrcode` dinamicamente e gera o data URL
  no navegador com `QRCode.toDataURL`. O link público não é enviado a nenhum
  serviço externo de QR.
- **Laboratório.** `/lab/publication` permite ler o status, publicar, rotacionar,
  despublicar, copiar o link, ver o QR e ler a publicação pelo endpoint público
  com o JSON bruto.
- **OpenAPI.** Nova tag `Publicação` e três caminhos documentados: status,
  rotação e leitura pública. A rota legada continua documentada.

## Números

| Métrica                       | Resultado                          |
| ----------------------------- | ---------------------------------- |
| Testes                        | 264 passed, 2 skipped              |
| Arquivos de teste             | 32 passed, 1 skipped               |
| Testes novos                  | 6 (5 publicação + 1 OpenAPI)       |
| Cobertura de statements/lines | 94,07%                             |
| Cobertura de branches         | 82,81%                             |
| Cobertura de funções          | 90,80%                             |
| Rotas no build                | 48                                 |
| `npm run verify`              | verde (lint, tipos, testes, build) |

O smoke no build de produção respondeu **200** em `/`, `/criar`,
`/lab/publication`, `/lab/wizard` e `/api/openapi.json`. O OpenAPI contém os três
caminhos novos. `/a/pub_smoke_invalido` respondeu **500** localmente porque o
Prisma encontrou o banco sem a tabela `public.Album` (`P2021`): é a ausência de
Postgres/migração nesta máquina, não um erro de roteamento. A página compilou e
executou o serviço; o 404 real depende do banco migrado.

## Pendente

| Item                                | Motivo                    | Como validar                                                  |
| ----------------------------------- | ------------------------- | ------------------------------------------------------------- |
| Publicar/ler com Postgres real      | sem Docker/Postgres local | subir o Compose, migrar, criar álbum, publicar e abrir o link |
| Imagens e áudio reais no S3/MinIO   | sem storage local         | compor com fotos `READY`, publicar e conferir URLs assinadas  |
| Smoke da página pública com dados   | tabela `Album` ausente    | repetir `/a/<token>` após `db:deploy` e seed                  |
| QA visual, teclado e leitor de tela | browser desconectado      | percorrer `/a/<token>` e `/lab/publication`                   |
| Leitura real do QR em celular       | sem dispositivo no loop   | apontar a câmera para o QR do painel e abrir a página         |
| TTL de mídia em leituras longas     | decisão de arquitetura    | avaliar TTL maior ou renovação para a página pública          |
| Revogação por leitor e analytics    | fora do escopo da etapa   | Etapa 13 (confiança) e produto                                |
| Exportação do livro publicado       | Etapa 12                  | PDF/impressão a partir dos mesmos spreads                     |

## Riscos e decisões

1. **O token público aparece uma única vez.** Se o criador fechar o painel antes
   de copiar, o link não pode ser exibido de novo; a saída é rotacionar, o que
   invalida o anterior. O painel avisa e oferece o botão de novo link. Isso é
   consequência direta do modelo token-only, não um bug.
2. **Rotação é destrutiva para o link antigo.** Não há janela de convivência
   entre o token antigo e o novo. Quem já recebeu o link perde o acesso na hora.
   É intencional para revogação, mas exige confirmação na UI.
3. **`publishedAt` é preservado na rotação.** A data representa a primeira
   publicação do livro, não a última troca de link. A auditoria registra cada
   rotação com `rotated: true`.
4. **Despublicar apaga `publishedAt`.** O status volta a `UNPUBLISHED` e uma nova
   publicação grava uma nova data. Não há histórico de publicação além da
   auditoria.
5. **Página pública é dinâmica e sem cache.** Cada leitura resolve o token e
   assina a mídia. Isso evita servir URLs expiradas de cache, mas aumenta o custo
   por acesso. CDN/cache com invalidação na rotação fica para a Etapa 13/14.
6. **URLs assinadas de 15 minutos.** A página é renderizada com URLs válidas no
   momento da leitura. Um leitor que deixar a página aberta por muito tempo e só
   então rolar até imagens não carregadas pode ver falhas. Um TTL maior para a
   leitura pública ou um endpoint de renovação é o próximo ajuste natural.
7. **Sem indexação.** A página usa `noindex, nofollow` e o link é secreto. Ainda
   assim, qualquer pessoa com o link lê: não há senha, conta ou limite por
   leitor. O rodapé e o painel avisam.
8. **IA é transparente, mas não é moderação.** O aviso e os selos mostram a
   origem assistida; não avaliam qualidade, fatos ou direitos. Moderação e
   denúncia ficam para a Etapa 13.
9. **Spreads salvos vencem a composição automática.** Se o álbum foi composto e
   publicado, a página mostra exatamente o que foi salvo. Fotos ou cartas
   adicionadas depois não aparecem até recompor — comportamento consistente com
   o editor e com a exportação futura.
10. **Rota legada mantida.** `/api/v1/public/:token` continua devolvendo o
    formato antigo. A rota nova é a recomendada para a página e para novos
    clientes; a remoção da legada exige uma decisão de versionamento.
