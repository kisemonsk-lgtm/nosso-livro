# Relatório — Etapa 5 — Auto-composição

**Data:** 2026-11-29
**Status:** concluída no código e nos testes locais; QA visual de seeds pendente.

## O que funciona

- `npm run verify` verde: ESLint, `tsc --noEmit`, 175 testes (2 pulados),
  cobertura e build de produção com 27 rotas.
- `composeAlbum(input, { seed, maxSpreads })` transforma seções de fotos,
  textos, cartas e citações em uma sequência de spreads.
- PRNG determinístico (FNV-1a + mulberry32): a mesma seed produz exatamente o
  mesmo livro, sem depender de `Math.random` nem da ordem de processos.
- Escolha de layout considera quantidade de fotos, orientação (retrato,
  paisagem, panorâmica, quadrada), capacidade de texto, papel do spread e
  penalidades para layout/família vizinhos.
- Abertura consome a primeira foto e usa `l26`/`l30`/`l01`/`l09`; sem foto,
  usa `l25`. O fechamento é sempre `l34` (colofão).
- Seções com título geram página de capítulo (`l25` ou `l26`); citações com
  foto usam `l15`/`l31` e, sem foto, viram `l13`.
- Fotos são distribuídas em blocos de 1–6 ou 9; nenhuma foto é perdida.
- Texto que excede a capacidade do spread vira spread de carta `l13`, em
  pedaços que respeitam palavra e limite.
- Layout imediatamente vizinho nunca se repete; família vizinha é
  desencorajada, mas permitida quando não há alternativa.
- Avisos explícitos: `empty_album`, `truncated`, `adjacent_repeat` e
  `closing_truncated`; estatísticas de spreads, fotos, texto e famílias.
- `/lab/compose` permite trocar a seed e inspecionar todos os spreads com o
  mesmo renderizador da página pública.
- 13 testes cobrem determinismo, variação por seed, cobertura de fotos, não
  repetição, faixa de fotos, capacidade de texto, capítulos, texto longo,
  álbum vazio, truncamento e estatísticas.

## Números

| Métrica                       | Resultado             |
| ----------------------------- | --------------------- |
| Testes                        | 175 passed, 2 skipped |
| Testes de composição          | 13                    |
| Cobertura de statements/lines | 91,43%                |
| Cobertura de branches         | 78,84%                |
| Rotas no build                | 27                    |

## Pendente

| Item                         | Motivo             | Como validar                            |
| ---------------------------- | ------------------ | --------------------------------------- |
| QA visual de várias seeds    | revisão humana     | abrir `/lab/compose` em desktop/celular |
| Música na composição         | Etapa 7            | integrar faixas e spreads `l23`/`l24`   |
| Retrospectiva e datas        | Etapa 8            | usar `l22` com linha do tempo           |
| Ajuste manual pós-composição | Etapa 6/10         | editor sobre os spreads persistidos     |
| Fotos com proporção extrema  | `object-fit` atual | revisar recorte na galeria              |

## Riscos e decisões

1. **Seed é contrato de pré-visualização.** Guardar a seed junto do álbum
   permite recompor o mesmo livro; hoje ela é opcional e o padrão é
   `nosso-livro`.
2. **Heurística, não IA.** A escolha é explicável e testável. Quando a Etapa 9
   entrar, a IA escreve texto; ela não decide layout.
3. **Texto excedente não é descartado.** Vira carta; o único corte explícito é
   o colofão, que emite `closing_truncated`.
4. **Limite de 80 spreads.** Protege o banco e a UI; o aviso `truncated` deixa
   claro que houve corte.
5. **Capítulos ainda não são entidades.** `chapterId` fica nulo até o modelo de
   capítulos existir; o título do spread carrega a informação visual.
6. **Sem música nem áudio real.** `l23`/`l24` existem, mas a composição não
   injeta áudio até a Etapa 7.

## Próximo passo

Etapa 6 — engine do álbum: pré-visualizar e aplicar a composição sobre fotos e
cartas persistidas, com URLs assinadas, substituição segura e laboratório
`/lab/book`.
