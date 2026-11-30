# Relatório — Etapa 10 — Wizard

**Data:** 2026-11-29
**Status:** concluída no código, nos testes locais, no build e no smoke HTTP/SSR.
Postgres/S3 reais, fluxo com banco e QA visual continuam pendentes.

## O que funciona

- `src/server/wizard.ts` é uma máquina de estados pura e determinística. Não
  chama banco, storage ou rede: recebe um snapshot do acervo e devolve passos,
  progresso, bloqueios, avisos, próximo/anterior e o marcador de conclusão.
- São sete passos: **história**, **pessoas**, **fotos**, **memórias**, **música**,
  **livro** e **revisão**. Cinco são obrigatórios (`story`, `people`, `photos`,
  `book`, `review`); `memories` e `music` são opcionais. O progresso conta apenas
  os obrigatórios, então o wizard pode chegar a 100% sem carta nem trilha.
- `WizardService` autentica por `editToken`, monta o snapshot com pessoas,
  imagens, cartas, faixas e spreads, e devolve a view completa. O mesmo serviço
  conclui a criação.
- `GET /api/v1/albums/:id/wizard` devolve `{ wizard }` com álbum, estado,
  pessoas, cartas, contagens e livro. `POST .../wizard/complete` devolve
  `{ wizard, completedAt, alreadyCompleted }`.
- A conclusão é idempotente. Na primeira vez grava
  `album.settings.wizard = { completedAt, version: 1 }`, registra a auditoria
  `wizard.complete` e devolve o estado final. Repetir não reescreve a data nem
  duplica a auditoria.
- Quando falta algo, `POST .../complete` responde **409 `wizard_incomplete`** com
  `details.blockers` contendo código, passo e mensagem. O cliente mostra a lista
  e continua no fluxo.
- Concluir **não publica**. O álbum permanece `DRAFT`; a publicação com link e QR
  Code é a Etapa 11.
- `/criar` tem tela inicial (título + tema), os sete passos e a revisão. A tela
  inicial cria o álbum via `POST /api/v1/albums`; o wizard lê o acervo real, sem
  tabela nova e sem estado paralelo.
- Retomada: o link de edição é `/criar#editar=<albumId>.<editToken>`. O token
  fica no fragmento, que o navegador não envia ao servidor; o cliente o guarda em
  `sessionStorage`, limpa o hash com `history.replaceState` e oferece cópia do
  link. Quem tem o link retoma em outro dispositivo. Sem o link não há
  recuperação — não existe conta, e-mail ou senha.
- Validação por passo:
  - **História:** título vazio bloqueia; tema desconhecido vira aviso e o design
    system usa o padrão.
  - **Pessoas:** pelo menos uma pessoa; papéis e relação são livres.
  - **Fotos:** pelo menos uma imagem `READY`. Fotos `PENDING`/`PROCESSING`
    bloqueiam com mensagem própria; fotos `FAILED` geram aviso e podem ser
    reenviadas.
  - **Memórias:** opcional. Sem cartas, o livro fica só de imagens e o wizard
    avisa.
  - **Música:** opcional. Sem trilha, avisa que o livro funciona em silêncio;
    mais de cinco faixas gera aviso.
  - **Livro:** exige spreads persistidos (`mode === 'stored'`). Prévia em memória
    não libera a conclusão.
  - **Revisão:** repete os bloqueios anteriores e avisa quando o álbum já está
    publicado.
- O passo de livro usa a engine existente: prévia, composição e recomposição com
  confirmação. Recompor substitui spreads e recria cartas anexadas; o diálogo
  avisa que edições manuais serão perdidas.
- Cartas editadas podem receber `aiAssisted: true`. A atualização aceita apenas
  `true` e nunca limpa a marcação; o texto continua editável e a origem fica
  registrada.
- `/lab/wizard` inspeciona a resposta: progresso, próximo passo, passos com
  bloqueios/avisos, contagens, modo do livro, conclusão, link de edição e JSON
  bruto.
- OpenAPI ganhou a tag `Wizard` e os dois caminhos, com respostas 200, 404, 409 e 429.
- Smoke HTTP no build de produção: `/criar` 200, `/lab/wizard` 200,
  `/api/openapi.json` 200 com os dois caminhos e a tag `Wizard`, `/health` 200.

## Números

| Métrica                       | Resultado               |
| ----------------------------- | ----------------------- |
| Testes                        | 258 passed, 2 skipped   |
| Arquivos de teste             | 31 passed, 1 skipped    |
| Testes novos                  | 13 (12 wizard + 1 HTTP) |
| Cobertura de statements/lines | 94,05%                  |
| Cobertura de branches         | 82,71%                  |
| Cobertura de funções          | 90,90%                  |
| `wizard.ts`                   | 100% statements         |
| Rotas no build                | 43                      |

`npm run verify` (lint + typecheck + cobertura + build) passou depois das últimas
correções. Os dois testes pulados são os de integração com Postgres. A suíte de
`content-service` também cobre a marcação `aiAssisted` na atualização de carta.

## Pendente

| Item                               | Motivo                    | Como validar                                             |
| ---------------------------------- | ------------------------- | -------------------------------------------------------- |
| API do wizard com Postgres real    | sem Docker/Postgres local | subir o Compose, criar álbum e chamar GET/POST do wizard |
| S3/MinIO e upload real de fotos    | sem storage local         | enviar imagem, aguardar `READY` e concluir o passo       |
| QA visual e de leitor de tela      | browser desconectado      | percorrer `/criar` e `/lab/wizard` no teclado e leitor   |
| Retomada pelo rascunho do servidor | decisão da etapa          | avaliar se o `Draft` deve guardar um ponteiro sem token  |
| Publicação e QR Code               | Etapa 11                  | publicar a partir da revisão e abrir o link público      |
| Catálogo de música com arquivos    | áudio real ausente        | popular `music/catalog/*.m4a` e testar a trilha          |
| Revisão de spreads manuais         | Etapa 6/12                | editar spread manual e conferir recomposição             |

## Riscos e decisões

1. **O link é a chave.** Perder o link de edição significa perder o acesso ao
   álbum; não há conta para recuperar. A UI avisa e oferece cópia, mas o risco é
   inerente ao modelo token-only. Um e-mail opcional de recuperação exigiria
   repensar o ADR 2.
2. **Token no fragmento.** O fragmento não chega ao servidor nem aos logs, mas
   fica no histórico e no `sessionStorage` do navegador. Em computador
   compartilhado, fechar a aba limpa o `sessionStorage`; o link copiado continua
   sendo uma credencial bearer. Não há segundo fator.
3. **Sem tabela nova.** O wizard é uma leitura do acervo; a conclusão é um
   marcador em `album.settings`. Isso evita migração e estado duplicado, mas
   significa que o marcador não é uma entidade consultável. Consultas por
   conclusão exigiriam índice/coluna na Etapa 11 ou 13.
4. **Conclusão idempotente.** O primeiro `completedAt` é preservado. Editar ou
   recompor depois não apaga o marco; isso é intencional para manter a história
   da criação. Se o produto quiser “reconcluir”, será uma decisão explícita.
5. **Livro persistido, não prévia.** O passo do livro exige composição salva. A
   prévia é útil para decidir, mas não prova que o livro foi gravado; a regra
   evita concluir um álbum sem spreads.
6. **Recomposição destrutiva.** `replace: true` apaga spreads e cartas anexadas.
   O diálogo avisa, mas não há undo. Um histórico de versões do livro fica para
   confiança/exportação.
7. **Fotos em processamento bloqueiam.** O usuário não consegue concluir
   enquanto o worker não termina. O polling de 2,5 s e o botão de retry cobrem o
   caminho feliz; sem storage real, esse trecho não foi exercitado no navegador.
8. **`aiAssisted` é monotônico.** A API só aceita `true`; não existe “desmarcar”.
   Isso preserva a proveniência, mas impede corrigir uma marcação aplicada por
   engano. A correção exigiria auditoria e uma decisão de produto.
9. **Rascunho do servidor não guarda token.** O álbum é criado no início, então
   o `Draft` não é a fonte de verdade do wizard. Guardar o `editToken` no
   rascunho ampliaria a superfície de vazamento; o link no fragmento é mais
   seguro. O custo é depender do link para retomar em outro dispositivo.
10. **Sem banco real, o smoke para no SSR.** As rotas do wizard foram validadas
    por testes de serviço e pelo build; a chamada HTTP com Prisma fica para o
    ambiente com Postgres.
