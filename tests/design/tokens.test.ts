import { describe, expect, it } from 'vitest';
import {
  BASE_TOKENS,
  DEFAULT_THEME_KEY,
  THEMES,
  THEME_KEYS,
  THEME_LIST,
  contrastRatio,
  meetsContrast,
  relativeLuminance,
  resolveTheme,
  themeVariables,
} from '@/design/tokens';

describe('temas', () => {
  it('tem seis temas únicos e todos resolvem', () => {
    expect(THEME_KEYS).toHaveLength(6);
    expect(new Set(THEME_KEYS).size).toBe(6);
    expect(THEME_LIST).toHaveLength(6);

    for (const key of THEME_KEYS) {
      expect(resolveTheme(key).key).toBe(key);
    }
  });

  it('cai no tema padrão para chave vazia ou desconhecida', () => {
    expect(resolveTheme(undefined).key).toBe(DEFAULT_THEME_KEY);
    expect(resolveTheme(null).key).toBe(DEFAULT_THEME_KEY);
    expect(resolveTheme('inexistente').key).toBe(DEFAULT_THEME_KEY);
  });

  it('mantém contraste AA em texto e acento', () => {
    for (const theme of THEME_LIST) {
      expect(
        contrastRatio(theme.ink, theme.paper),
        `${theme.key}: tinta sobre papel`,
      ).toBeGreaterThanOrEqual(7);
      expect(
        contrastRatio(theme.muted, theme.paper),
        `${theme.key}: secundário sobre papel`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(theme.accent, theme.paper),
        `${theme.key}: acento sobre papel`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(theme.accentInk, theme.accent),
        `${theme.key}: tinta do acento`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('gera todas as variáveis CSS esperadas', () => {
    const variables = themeVariables(THEMES.papel);

    for (const name of [
      '--paper',
      '--paper-deep',
      '--ink',
      '--muted',
      '--accent',
      '--accent-ink',
      '--rule',
      '--font-serif',
      '--space-4',
      '--radius-md',
      '--shadow-1',
    ]) {
      expect(variables[name], name).toBeTruthy();
    }

    expect(variables['--space-4']).toBe(BASE_TOKENS.space4);
  });
});

describe('contraste', () => {
  it('preto e branco dão 21:1', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
  });

  it('rejeita hex inválido', () => {
    expect(() => relativeLuminance('#xyz')).toThrow(/hexadecimal/i);
  });

  it('respeita o limite mínimo', () => {
    expect(meetsContrast('#000000', '#ffffff')).toBe(true);
    expect(meetsContrast('#777777', '#888888')).toBe(false);
    expect(meetsContrast('#777777', '#888888', 1.2)).toBe(true);
  });
});
