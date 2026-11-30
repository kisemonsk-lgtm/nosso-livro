/**
 * Catálogo curado de demonstração. Os metadados e as licenças são reais; os
 * arquivos de áudio precisam existir no bucket sob `audioKey` (ou o operador
 * substitui a lista pela sua própria curadoria).
 *
 * O player nunca recebe a faixa inteira: ao selecionar uma faixa, o serviço
 * gera um clipe AAC de até 30 s e assina somente esse clipe.
 */
export interface CatalogSeedTrack {
  title: string;
  artist: string;
  license: string;
  licenseUrl: string | null;
  audioKey: string;
  durationMs: number;
}

const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';

export const MUSIC_CATALOG: CatalogSeedTrack[] = [
  {
    title: 'Manhã de domingo',
    artist: 'Estúdio Nosso Livro',
    license: 'CC0 1.0',
    licenseUrl: CC0,
    audioKey: 'music/catalog/manha-de-domingo.m4a',
    durationMs: 168_000,
  },
  {
    title: 'Mar de dentro',
    artist: 'Estúdio Nosso Livro',
    license: 'CC0 1.0',
    licenseUrl: CC0,
    audioKey: 'music/catalog/mar-de-dentro.m4a',
    durationMs: 201_000,
  },
  {
    title: 'Varanda às seis',
    artist: 'Estúdio Nosso Livro',
    license: 'CC0 1.0',
    licenseUrl: CC0,
    audioKey: 'music/catalog/varanda-as-seis.m4a',
    durationMs: 154_000,
  },
  {
    title: 'Primeira casa',
    artist: 'Estúdio Nosso Livro',
    license: 'CC0 1.0',
    licenseUrl: CC0,
    audioKey: 'music/catalog/primeira-casa.m4a',
    durationMs: 187_000,
  },
  {
    title: 'Rua de trás',
    artist: 'Estúdio Nosso Livro',
    license: 'CC0 1.0',
    licenseUrl: CC0,
    audioKey: 'music/catalog/rua-de-tras.m4a',
    durationMs: 142_000,
  },
  {
    title: 'Depois da chuva',
    artist: 'Estúdio Nosso Livro',
    license: 'CC0 1.0',
    licenseUrl: CC0,
    audioKey: 'music/catalog/depois-da-chuva.m4a',
    durationMs: 176_000,
  },
];
