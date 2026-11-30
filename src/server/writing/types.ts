export const WRITING_KINDS = [
  'DEDICATION',
  'LETTER',
  'VOW',
  'OPEN_WHEN',
  'PLAYLIST_NOTE',
  'CAPTION',
  'CUSTOM',
] as const;

export type WritingKind = (typeof WRITING_KINDS)[number];

export const WRITING_TONES = ['afetuoso', 'saudade', 'engracado', 'poetico', 'direto'] as const;

export type WritingTone = (typeof WRITING_TONES)[number];

export const WRITING_LENGTHS = ['curto', 'medio', 'longo'] as const;

export type WritingLength = (typeof WRITING_LENGTHS)[number];

export const WRITING_MAX_NOTES = 2000;

export const WRITING_MAX_CHARS: Record<WritingLength, number> = {
  curto: 280,
  medio: 900,
  longo: 1800,
};

export const WRITING_KIND_LABEL: Record<WritingKind, string> = {
  DEDICATION: 'Dedicatória',
  LETTER: 'Carta',
  VOW: 'Promessa',
  OPEN_WHEN: 'Abra quando',
  PLAYLIST_NOTE: 'Nota de playlist',
  CAPTION: 'Legenda',
  CUSTOM: 'Memória',
};

export const WRITING_TONE_LABEL: Record<WritingTone, string> = {
  afetuoso: 'Afetuoso',
  saudade: 'Saudade',
  engracado: 'Engraçado',
  poetico: 'Poético',
  direto: 'Direto',
};

export const WRITING_LENGTH_LABEL: Record<WritingLength, string> = {
  curto: 'Curto',
  medio: 'Médio',
  longo: 'Longo',
};

export interface WritingContext {
  kind: WritingKind;
  tone: WritingTone;
  length: WritingLength;
  notes: string;
  recipient?: string;
  signature?: string;
  albumTitle?: string;
}
