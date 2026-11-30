export type ThemeKey = 'papel' | 'classico' | 'jardim' | 'noite' | 'mar' | 'aurora';

export interface ThemeTokens {
  key: ThemeKey;
  name: string;
  description: string;
  colorScheme: 'light' | 'dark';
  paper: string;
  paperDeep: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  rule: string;
  glow: string;
  fontSerif: string;
  fontSans: string;
  fontMono: string;
  fontDisplay: string;
}

/**
 * Temas são código, não banco: o álbum guarda só a chave. Trocar um tema aqui
 * vale para todos os álbuns que o usam e mantém o contraste sob teste.
 */
export const THEMES: Record<ThemeKey, ThemeTokens> = {
  papel: {
    key: 'papel',
    name: 'Papel',
    description: 'Creme quente, tinta marrom e vermelho de selo. O tema padrão.',
    colorScheme: 'light',
    paper: '#f6f0e6',
    paperDeep: '#ebe1d2',
    ink: '#2b2420',
    muted: '#6f645c',
    accent: '#8c3b2e',
    accentInk: '#fffdf8',
    rule: '#d8cbb8',
    glow: 'rgba(255, 250, 241, 0.85)',
    fontSerif: "'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Georgia, serif",
    fontSans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontMono: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
    fontDisplay: "'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Georgia, serif",
  },
  classico: {
    key: 'classico',
    name: 'Clássico',
    description: 'Marfim, azul-petróleo e composição editorial sóbria.',
    colorScheme: 'light',
    paper: '#f7f2e8',
    paperDeep: '#eae2d3',
    ink: '#1f2328',
    muted: '#5d646b',
    accent: '#1f4e5f',
    accentInk: '#f8fbfc',
    rule: '#d6d0c4',
    glow: 'rgba(255, 253, 247, 0.8)',
    fontSerif: "Georgia, 'Times New Roman', serif",
    fontSans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontMono: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
    fontDisplay: "Georgia, 'Times New Roman', serif",
  },
  jardim: {
    key: 'jardim',
    name: 'Jardim',
    description: 'Verde de folha, papel claro e acentos terrosos.',
    colorScheme: 'light',
    paper: '#eef2e4',
    paperDeep: '#e0e7d2',
    ink: '#243024',
    muted: '#5d6a58',
    accent: '#4d6b3c',
    accentInk: '#f8fbf4',
    rule: '#cfd8bf',
    glow: 'rgba(250, 253, 243, 0.8)',
    fontSerif: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
    fontSans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontMono: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
    fontDisplay: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  },
  noite: {
    key: 'noite',
    name: 'Noite',
    description: 'Fundo profundo, tinta clara e dourado para leitura à meia-luz.',
    colorScheme: 'dark',
    paper: '#17181c',
    paperDeep: '#202229',
    ink: '#f2ede4',
    muted: '#b9b2a6',
    accent: '#d9a05b',
    accentInk: '#1b140b',
    rule: '#34363f',
    glow: 'rgba(217, 160, 91, 0.12)',
    fontSerif: "Georgia, 'Times New Roman', serif",
    fontSans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontMono: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
    fontDisplay: "Georgia, 'Times New Roman', serif",
  },
  mar: {
    key: 'mar',
    name: 'Mar',
    description: 'Azul claro, horizonte e tipografia limpa para histórias de viagem.',
    colorScheme: 'light',
    paper: '#eaf2f5',
    paperDeep: '#dbe9ee',
    ink: '#172a33',
    muted: '#4f6570',
    accent: '#1f6f8b',
    accentInk: '#f5fbfd',
    rule: '#c5d7df',
    glow: 'rgba(247, 252, 254, 0.8)',
    fontSerif: "'Palatino Linotype', 'Book Antiqua', Georgia, serif",
    fontSans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontMono: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
    fontDisplay: "'Palatino Linotype', 'Book Antiqua', Georgia, serif",
  },
  aurora: {
    key: 'aurora',
    name: 'Aurora',
    description: 'Lilás suave, ameixa e um toque noturno sem perder legibilidade.',
    colorScheme: 'light',
    paper: '#f3edf6',
    paperDeep: '#e8dfee',
    ink: '#2a2133',
    muted: '#6b5f73',
    accent: '#7b3f8c',
    accentInk: '#fdf8ff',
    rule: '#dccfe3',
    glow: 'rgba(253, 249, 255, 0.8)',
    fontSerif: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
    fontSans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontMono: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
    fontDisplay: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  },
};

export const THEME_KEYS = Object.keys(THEMES) as ThemeKey[];
export const THEME_LIST = THEME_KEYS.map((key) => THEMES[key]);
export const DEFAULT_THEME_KEY: ThemeKey = 'papel';

export function resolveTheme(key: string | null | undefined): ThemeTokens {
  if (key && key in THEMES) return THEMES[key as ThemeKey];
  return THEMES[DEFAULT_THEME_KEY];
}

export const BASE_TOKENS = {
  space1: '0.25rem',
  space2: '0.5rem',
  space3: '0.75rem',
  space4: '1rem',
  space5: '1.5rem',
  space6: '2rem',
  space7: '3rem',
  space8: '4.5rem',
  radiusSm: '6px',
  radiusMd: '12px',
  radiusLg: '20px',
  radiusPill: '999px',
  shadow1: '0 1px 2px rgba(20, 15, 10, 0.08)',
  shadow2: '0 18px 40px -24px rgba(20, 15, 10, 0.35)',
  measure: '34rem',
  ease: 'cubic-bezier(0.22, 1, 0.36, 1)',
  duration: '180ms',
} as const;

export function themeVariables(theme: ThemeTokens): Record<string, string> {
  return {
    '--paper': theme.paper,
    '--paper-deep': theme.paperDeep,
    '--ink': theme.ink,
    '--muted': theme.muted,
    '--accent': theme.accent,
    '--accent-ink': theme.accentInk,
    '--rule': theme.rule,
    '--glow': theme.glow,
    '--font-serif': theme.fontSerif,
    '--font-sans': theme.fontSans,
    '--font-mono': theme.fontMono,
    '--font-display': theme.fontDisplay,
    '--space-1': BASE_TOKENS.space1,
    '--space-2': BASE_TOKENS.space2,
    '--space-3': BASE_TOKENS.space3,
    '--space-4': BASE_TOKENS.space4,
    '--space-5': BASE_TOKENS.space5,
    '--space-6': BASE_TOKENS.space6,
    '--space-7': BASE_TOKENS.space7,
    '--space-8': BASE_TOKENS.space8,
    '--radius-sm': BASE_TOKENS.radiusSm,
    '--radius-md': BASE_TOKENS.radiusMd,
    '--radius-lg': BASE_TOKENS.radiusLg,
    '--radius-pill': BASE_TOKENS.radiusPill,
    '--shadow-1': BASE_TOKENS.shadow1,
    '--shadow-2': BASE_TOKENS.shadow2,
    '--measure': BASE_TOKENS.measure,
    '--ease': BASE_TOKENS.ease,
    '--duration': BASE_TOKENS.duration,
  };
}

function channelPair(value: string): number {
  const normalized = value.replace('#', '');
  if (!/^[0-9a-f]{2}$/i.test(normalized)) {
    throw new Error(`Cor hexadecimal inválida: ${value}`);
  }
  return Number.parseInt(normalized, 16) / 255;
}

function linear(value: string): number {
  const c = channelPair(value);
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Luminância relativa WCAG 2.2. */
export function relativeLuminance(hex: string): number {
  const normalized = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(normalized)) {
    throw new Error(`Cor hexadecimal inválida: ${hex}`);
  }

  const r = linear(normalized.slice(0, 2));
  const g = linear(normalized.slice(2, 4));
  const b = linear(normalized.slice(4, 6));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

export function meetsContrast(foreground: string, background: string, minimum = 4.5): boolean {
  return contrastRatio(foreground, background) >= minimum;
}
