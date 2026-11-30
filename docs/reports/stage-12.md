# Relatório — Etapa 12 — Exportações

**Data:** 2026-11-29
**Status:** concluída no código, nos testes locais, no build e no smoke HTTP das
páginas. Postgres/S3 reais, impressão em navegador e QA visual continuam
pendentes.

## O que funciona

- **Versão de impressão fiel aos spreads.** `/a/[token]/imprimir` renderiza o
  livro publicado com o mesmo `SpreadCanvas` dos 34 layouts, sem menus, em
  páginas 4:3 (`@page 320mm × 240mm`). O botão “Imprimir / Salvar como PDF” abre
  o diálogo do navegador; o PDF é gerado localmente, sem enviar o livro a um
  serviço externo.
- **Impressão do editor.** `/imprimir` lê o link de edição do fragmento
  (`#editar=<albumId>.<editToken>`) ou do `sessionStorage`, busca
  `GET /api/v1/albums/:id/book` com Bearer e monta a mesma versão de impressão.
  Se o livro ainda não foi composto, avisa que a prévia é em memória e que
  recompor garante o resultado salvo.
- **Capa e créditos.** A versão de impressão tem uma capa com título, tema,
  contagens e pessoas, uma página por spread e uma página final de créditos com
  pessoas, música (título, artista e licença) e aviso de IA.
- **Fotos carregadas para impressão.** `SpreadCanvas` ganhou a prop `loading`;
  a impressão usa `eager` para reduzir o risco de fotos lazy ficarem fora do
  PDF. A leitura normal continua `lazy`.
- **Manifesto de exportação.** `GET /api/v1/albums/:id/export` devolve
  `{ manifest }` com versão, data, álbum, modo do livro, seed, estatísticas,
  avisos, pessoas, cartas, música, spreads (layout, texto, citação, carta, fotos,
  áudio, retrospectiva), contagem/aviso de IA, arquivos previstos e avisos de
  mídia ausente.
- **Arquivo ZIP.** `GET /api/v1/albums/:id/export/archive` gera
  `nosso-livro-<título>-<data>.zip` com:
  - `manifest.json` — o manifesto completo;
  - `livro.txt` — o livro em ordem de leitura, com pessoas, spreads, cartas,
    música e aviso de IA;
  - `LEIA-ME.txt` — o que é cada pasta e como obter o PDF pela impressão;
  - `fotos/` — uma variante processada por foto usada no livro, sem EXIF/GPS;
  - `musica/` — os clipes de até 30 s usados na trilha.
- **Deduplicação e limites.** Cada foto entra uma vez, mesmo que apareça em mais
  de um spread. O ZIP é montado em memória com `jszip` e recusa passar de 200 MB
  (`413 export_too_large`). Mídia ausente no storage não derruba o arquivo:
  vira aviso `missing_media` no manifesto e o restante é exportado.
- **Segurança.** As rotas de exportação exigem Bearer, usam rate limit próprio
  (6/min) e nunca devolvem hash/lookup. O ZIP contém apenas variantes
  processadas; os originais com metadados não são exportados. O token de edição
  não aparece em nenhum arquivo.
- **Laboratório.** `/lab/export` lê o manifesto, mostra contagens, arquivos,
  avisos e JSON bruto, baixa o ZIP e abre a impressão pelo link de edição ou por
  um `publicToken`.
- **OpenAPI.** Nova tag `Exportação` e os dois caminhos, incluindo a resposta
  `application/zip` e o 413.

## Números

| Métrica                       | Resultado                          |
| ----------------------------- | ---------------------------------- |
| Testes                        | 271 passed, 2 skipped              |
| Arquivos de teste             | 33 passed, 1 skipped               |
| Testes novos                  | 7 (6 exportação + 1 OpenAPI)       |
| Cobertura de statements/lines | 93,76%                             |
| Cobertura de branches         | 82,17%                             |
| Cobertura de funções          | 90,90%                             |
| Rotas no build                | 53                                 |
| `npm run verify`              | verde (lint, tipos, testes, build) |

O smoke no build de produção respondeu **200** em `/`, `/criar`, `/imprimir`,
`/lab/export`, `/lab/publication` e `/api/openapi.json`. O OpenAPI contém os dois
caminhos de exportação e a tag `Exportação`. `/a/<token>/imprimir` executou o
serviço e falhou localmente com `P2021` (tabela `Album` ausente), como na Etapa
11: falta Postgres/migração nesta máquina, não roteamento.

## Pendente

| Item                                | Motivo                     | Como validar                                                 |
| ----------------------------------- | -------------------------- | ------------------------------------------------------------ |
| Impressão/PDF com dados reais       | sem Postgres/S3 local      | publicar, abrir `/a/<token>/imprimir` e salvar em PDF        |
| Fidelidade em impressora e papel    | sem impressora/browser     | imprimir os 34 layouts e conferir corte, cor e tipografia    |
| ZIP com fotos e clipes reais        | sem storage local          | compor, baixar o ZIP e abrir as variantes e os clipes        |
| ZIP grande (>200 MB)                | limite de memória do JSZip | avaliar streaming/arquivo por partes na Etapa 13/14          |
| EPUB, DOCX ou PDF no servidor       | fora do escopo             | decisão de produto; hoje o PDF é a impressão do navegador    |
| Números de página e sumário         | não implementados          | avaliar no design de impressão da Etapa 14                   |
| QA visual, teclado e leitor de tela | browser desconectado       | percorrer `/imprimir` e `/lab/export`                        |
| Exportação de originais com EXIF    | decisão de privacidade     | não exportar; se necessário, criar opção explícita e avisada |

## Riscos e decisões

1. **PDF é impressão do navegador, não arquivo no servidor.** Essa escolha
   preserva os 34 layouts CSS sem duplicar o renderizador em PDF. O custo é
   depender do diálogo de impressão, das margens/cabeçalhos do navegador e da
   disponibilidade das URLs assinadas no momento. Um PDF server-side exigiria
   Chromium headless ou um renderizador paralelo.
2. **Página 4:3 customizada.** `@page 320mm × 240mm` mantém a proporção dos
   spreads. Algumas impressoras podem ignorar o tamanho e redimensionar; a
   validação em papel fica pendente. A4 paisagem exigiria margens ou corte.
3. **URLs assinadas de 15 minutos.** A impressão precisa ser disparada logo após
   abrir a página. Um leitor que deixar a aba aberta por muito tempo pode ver
   fotos quebradas; aumentar o TTL ou renovar URLs é o ajuste natural.
4. **ZIP em memória.** O `jszip` monta o arquivo inteiro em RAM; o limite de
   200 MB protege o processo, mas uma exportação grande ainda pode custar CPU e
   memória. Streaming com `archiver` ou jobs assíncronos fica para confiança/
   lançamento.
5. **Somente variantes processadas.** O ZIP não inclui originais. Isso evita
   vazar EXIF/GPS e mantém o arquivo menor, mas impede recuperar a resolução
   original pelo export. A origem continua no storage privado.
6. **Manifesto é a fonte do arquivo.** O `manifest.json` referencia caminhos
   relativos dentro do ZIP; URLs assinadas não são persistidas. Isso torna o
   arquivo portátil, mas exige que o consumidor leia o manifesto para relacionar
   spread e foto.
7. **Mídia ausente não bloqueia.** O ZIP continua com aviso. Para um arquivo
   “completo”, o usuário precisa reenviar a mídia ou recompor; a UI do
   laboratório mostra os avisos, mas a exportação não impede o download.
8. **Impressão carrega todas as fotos.** `loading="eager"` evita surpresas no
   PDF, mas uma prévia com muitas fotos pode consumir memória. O limite de 400
   imagens por álbum e a paginação por spread reduzem o risco.
9. **Áudio não vira som no papel.** A página de créditos lista faixa, artista e
   licença; o player não é impresso. O ZIP leva os clipes para quem quiser
   reutilizar.
10. **Exportação de álbum não publicado.** O manifesto e o ZIP funcionam para
    rascunhos autenticados, o que é útil para revisão. A impressão pública exige
    link ativo; a do editor usa o link de edição.
