# Relatório — Etapa 4 — Layouts (34)

**Data:** 2026-11-29
**Status:** concluída no código e nos testes locais; QA visual em dispositivo pendente.

## O que funciona

- `npm run verify` verde: ESLint, `tsc --noEmit`, 162 testes (2 pulados),
  cobertura e build de produção.
- 34 layouts com ids estáveis (`l01`…`l34`), distribuídos em 14 famílias:
  página inteira, dípticos, grades, editorial, colagem, silêncio, linha do
  tempo, cartas, retratos, panorama, capítulos, música, folha de contato e
  fechamento.
- Cada layout declara nome, descrição, faixa de fotos, capacidade de texto,
  grade CSS e slots tipados (`photo`, `text`, `quote`, `letter`, `caption`,
  `date`, `audio`, `ornament`).
- `SpreadCanvas` renderiza qualquer layout a partir do descritor, com foto real
  (`url`) ou gradiente de laboratório (`tone`), legenda, carta, citação, data,
  áudio com waveform estática e ornamento.
- `validateLayout` detecta grade não retangular, área sem slot, slot fora da
  grade, slot duplicado, id inválido e faixa de fotos inconsistente.
- Filtros `layoutFits`, `layoutsForPhotoCount` e fallback `resolveLayout`
  preparam a auto-composição da Etapa 5.
- Galeria `/lab/layouts` mostra os 34 spreads com conteúdo de exemplo, fatos e
  navegação por família.
- 9 testes de layout, incluindo renderização dos 34 e contagem de slots.

## Números

| Métrica          | Resultado             |
| ---------------- | --------------------- |
| Testes           | 162 passed, 2 skipped |
| Testes de layout | 9                     |
| Layouts          | 34                    |
| Famílias         | 14                    |
| Rotas no build   | 26                    |

## Pendente

| Item                          | Motivo              | Como validar                            |
| ----------------------------- | ------------------- | --------------------------------------- |
| QA visual de todos os spreads | revisão humana      | abrir `/lab/layouts` em desktop/celular |
| CSS de impressão por layout   | depende do export   | Etapa 12, junto do PDF                  |
| Ajuste manual de recorte      | produto             | editor pode oferecer `object-position`  |
| Fotos com proporção extrema   | `object-fit: cover` | testar panoramas e retratos altos       |

## Riscos e decisões

1. **Ids são contrato persistido.** `Spread.layoutId` guarda `l01`…`l34`.
   Renomear exige migração; o fallback evita quebra, mas muda o visual.
2. **Um renderizador, não 34 componentes.** O descritor é a fonte de verdade.
   Isso reduz duplicação e permite validar todos os layouts no mesmo teste.
3. **Texto é limitado por `line-clamp`.** Conteúdo maior que a capacidade é
   cortado visualmente; o editor deve avisar e a auto-composição deve escolher
   layout compatível.
4. **Container queries.** O tamanho da tipografia acompanha o spread, não a
   viewport. Navegadores antigos caem nos limites do `clamp`.
5. **Sem imagem real na galeria.** Os gradientes deixam claro que a peça é um
   laboratório; a página pública usará as variantes assinadas da Etapa 2.
6. **4:3 é a proporção de trabalho.** O PDF pode usar outra; o CSS de impressão
   entra na Etapa 12.

## Próximo passo

Etapa 5 — auto-composição: escolher layouts por conteúdo, evitar repetição
adjacente, equilibrar abertura/miolo/fechamento e manter seed determinístico.
