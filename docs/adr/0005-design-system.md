# ADR 0005 — Design system em tokens e temas

**Status:** aceito em 2026-11-29

## Contexto

O álbum precisa de uma identidade editorial consistente em 34 layouts, no
wizard, na página pública e nos exports. Temas não podem virar CSS espalhado
por componente, e contraste não pode depender de revisão manual.

## Decisão

1. **Temas são código.** `src/design/tokens.ts` define seis temas (`papel`,
   `classico`, `jardim`, `noite`, `mar`, `aurora`). O banco guarda só
   `Album.themeKey`; chave desconhecida cai em `papel`.
2. **Tema por escopo.** `ThemeScope` injeta variáveis CSS (`--paper`, `--ink`,
   `--accent`, fontes, espaços, raios e sombras) em uma `div`. A página pública
   inteira usa um escopo; o laboratório usa um por cartão.
3. **Contraste é teste.** `contrastRatio` implementa WCAG 2.2 e a suíte exige
   ≥7:1 para tinta/papel, ≥4.5:1 para texto secundário e acento, e ≥4.5:1 para
   texto sobre o acento em todos os temas.
4. **Componentes sem dependência visual externa.** Botão, campo, card, badge,
   alerta, diálogo, spinner e utilitários vivem em `src/components/ui`, com CSS
   Modules. O diálogo prende foco, fecha com Escape e devolve o foco ao gatilho.
5. **Fontes do sistema.** Nada de download de fonte nesta etapa: o produto
   carrega rápido e não depende de licença de terceiros. A stack é declarada
   por tema e pode ser trocada sem tocar nos componentes.

## Consequências

- Um tema novo é uma entrada em `THEMES` e um teste de contraste; nenhum
  componente muda.
- O HTML público carrega variáveis inline por álbum, o que permite cache por
  álbum sem CSS dinâmico no servidor.
- `color-mix()` é usado para estados derivados; navegadores antigos degradam
  para a cor base declarada.
- Testes de markup não substituem QA visual em dispositivo real; a página
  `/lab/design` existe para revisão humana.
