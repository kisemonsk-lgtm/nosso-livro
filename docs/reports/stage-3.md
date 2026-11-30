# Relatório — Etapa 3 — Design system

**Data:** 2026-11-29
**Status:** concluída no código e nos testes locais; QA visual em dispositivo pendente.

## O que funciona

- `npm run verify` verde: ESLint, `tsc --noEmit`, 153 testes (2 pulados),
  cobertura e build de produção.
- Seis temas em `src/design/tokens.ts`: `papel`, `classico`, `jardim`, `noite`,
  `mar` e `aurora`. Chave desconhecida cai em `papel`, sem quebrar álbuns
  antigos.
- `ThemeScope` aplica cor, tipografia, espaçamento, raio e sombra por escopo,
  com `color-scheme` correto para tema escuro.
- Contraste WCAG 2.2 testado em todos os temas: ≥7:1 para tinta sobre papel,
  ≥4.5:1 para secundário, acento e texto sobre o acento.
- Componentes base em `src/components/ui`: botão (4 variantes, 3 tamanhos,
  loading, block), link-botão, campo com label/dica/erro, input, textarea,
  select, card, badge, alerta, divisor, spinner e diálogo.
- Diálogo com `role="dialog"`, `aria-modal`, foco inicial, Tab preso, Escape,
  clique no overlay e devolução do foco ao gatilho.
- Página interativa `/lab/design` com troca de tema, escala tipográfica,
  amostras de cor, contraste calculado e todos os estados dos componentes.
- Foco visível, seleção e `prefers-reduced-motion` no CSS global.
- 16 testes de design; o teste de contraste impede regressão silenciosa.

## Números

| Métrica                        | Resultado                                         |
| ------------------------------ | ------------------------------------------------- |
| Testes                         | 153 passed, 2 skipped                             |
| Testes de design               | 16                                                |
| Temas                          | 6                                                 |
| Rotas no build                 | 25                                                |
| Cobertura global de statements | 90,48% (Etapa 2; design não entra no denominador) |

## Pendente

| Item                          | Motivo                    | Como validar                       |
| ----------------------------- | ------------------------- | ---------------------------------- |
| QA visual em dispositivo real | revisão humana            | abrir `/lab/design` no celular     |
| Leitor de tela                | revisão humana            | NVDA/VoiceOver no diálogo e campos |
| Regressão visual automatizada | sem Playwright nesta fase | adicionar screenshots na Etapa 13  |
| Fontes próprias               | decisão de performance    | trocar a stack nos tokens          |

## Riscos e decisões

1. **`color-mix()`.** Estados derivados usam mistura de cor nativa. Navegadores
   antigos mostram a cor base; contraste principal não depende disso.
2. **Fontes do sistema.** A aparência varia entre Windows, macOS e Android.
   É proposital nesta etapa; fontes próprias entram se a identidade exigir.
3. **Teste de markup não é teste visual.** A suíte cobre semântica e atributos;
   o QA humano continua necessário.
4. **Tema escuro é um tema, não um toggle.** `noite` é escolhido pelo criador;
   preferência do sistema não sobrescreve a identidade do álbum.
5. **Chaves de tema são contrato público.** Renomear uma chave exige migração
   de `Album.themeKey` ou alias; o fallback evita 500, mas não preserva a
   intenção visual.

## Próximo passo

Etapa 4 — 34 layouts de spread, com galeria `/lab/layouts`, contrato de dados e
testes de todos os layouts.
