export type LayoutFamily =
  | 'full'
  | 'duo'
  | 'grid'
  | 'editorial'
  | 'collage'
  | 'quiet'
  | 'timeline'
  | 'letter'
  | 'portrait'
  | 'panorama'
  | 'chapter'
  | 'music'
  | 'contact'
  | 'closing';

export type SlotKind =
  'photo' | 'text' | 'quote' | 'letter' | 'caption' | 'date' | 'audio' | 'ornament';

export interface LayoutSlot {
  id: string;
  area: string;
  kind: SlotKind;
  required?: boolean;
}

export interface LayoutGrid {
  columns: string;
  rows: string;
  /** Cada string é uma linha; os nomes viram `grid-template-areas`. */
  areas: string[];
}

export interface SpreadLayout {
  id: string;
  name: string;
  family: LayoutFamily;
  description: string;
  /** Mínimo e máximo de fotos que o layout aceita sem buracos. */
  photoRange: [number, number];
  /** Capacidade aproximada de texto, em caracteres. */
  textCapacity: number;
  grid: LayoutGrid;
  slots: LayoutSlot[];
}

export interface SpreadPhoto {
  id: string;
  url?: string;
  alt: string;
  caption?: string;
  /** Gradiente usado no laboratório quando não há URL real. */
  tone?: string;
  width?: number;
  height?: number;
  blurhash?: string;
}

export interface SpreadContent {
  photos: SpreadPhoto[];
  title?: string;
  body?: string;
  caption?: string;
  date?: string;
  quote?: { text: string; attribution?: string };
  letter?: { title?: string; body: string };
  audio?: {
    title: string;
    subtitle?: string;
    url?: string;
    credit?: string;
    license?: string;
    licenseUrl?: string;
    startMs?: number;
    endMs?: number;
  };
}

const photo = (area: string, required = true): LayoutSlot => ({
  id: area,
  area,
  kind: 'photo',
  required,
});

const text = (area: string): LayoutSlot => ({ id: area, area, kind: 'text', required: true });

/**
 * 34 layouts editoriais. A ordem é estável e o id é contrato persistido em
 * `Spread.layoutId`; renomear exige migração.
 */
export const SPREAD_LAYOUTS: SpreadLayout[] = [
  {
    id: 'l01',
    name: 'Página inteira',
    family: 'full',
    description: 'Uma foto sangra o spread inteiro. Sem texto, sem moldura.',
    photoRange: [1, 1],
    textCapacity: 0,
    grid: { columns: '1fr', rows: '1fr', areas: ['photo'] },
    slots: [photo('photo')],
  },
  {
    id: 'l02',
    name: 'Foto com legenda',
    family: 'full',
    description: 'Foto dominante e uma legenda curta ancorada embaixo.',
    photoRange: [1, 1],
    textCapacity: 120,
    grid: { columns: '1fr', rows: '1fr auto', areas: ['photo', 'caption'] },
    slots: [photo('photo'), { id: 'caption', area: 'caption', kind: 'caption' }],
  },
  {
    id: 'l03',
    name: 'Díptico',
    family: 'duo',
    description: 'Duas fotos do mesmo tamanho, lado a lado, sem hierarquia.',
    photoRange: [2, 2],
    textCapacity: 0,
    grid: { columns: '1fr 1fr', rows: '1fr', areas: ['left right'] },
    slots: [photo('left'), photo('right')],
  },
  {
    id: 'l04',
    name: 'Díptico com legenda',
    family: 'duo',
    description: 'Dois quadros iguais e uma legenda que atravessa a base.',
    photoRange: [2, 2],
    textCapacity: 160,
    grid: { columns: '1fr 1fr', rows: '1fr auto', areas: ['left right', 'cap cap'] },
    slots: [photo('left'), photo('right'), { id: 'cap', area: 'cap', kind: 'caption' }],
  },
  {
    id: 'l05',
    name: 'Tríptico',
    family: 'duo',
    description: 'Três fotos em colunas iguais; a última pode ficar vazia.',
    photoRange: [2, 3],
    textCapacity: 0,
    grid: { columns: '1fr 1fr 1fr', rows: '1fr', areas: ['a b c'] },
    slots: [photo('a'), photo('b'), photo('c', false)],
  },
  {
    id: 'l06',
    name: 'Mosaico 2+1',
    family: 'collage',
    description: 'Uma foto alta à esquerda e duas empilhadas à direita.',
    photoRange: [2, 3],
    textCapacity: 0,
    grid: { columns: '2fr 1fr', rows: '1fr 1fr', areas: ['a b', 'a c'] },
    slots: [photo('a'), photo('b'), photo('c')],
  },
  {
    id: 'l07',
    name: 'Grade 2×2',
    family: 'grid',
    description: 'Quatro fotos iguais. O ritmo mais democrático do livro.',
    photoRange: [3, 4],
    textCapacity: 0,
    grid: { columns: '1fr 1fr', rows: '1fr 1fr', areas: ['a b', 'c d'] },
    slots: [photo('a'), photo('b'), photo('c'), photo('d', false)],
  },
  {
    id: 'l08',
    name: 'Grade 3×2',
    family: 'grid',
    description: 'Seis quadros em grade fechada, ideal para uma sequência.',
    photoRange: [4, 6],
    textCapacity: 0,
    grid: { columns: 'repeat(3, 1fr)', rows: '1fr 1fr', areas: ['a b c', 'd e f'] },
    slots: [photo('a'), photo('b'), photo('c'), photo('d'), photo('e'), photo('f', false)],
  },
  {
    id: 'l09',
    name: 'Editorial esquerda',
    family: 'editorial',
    description: 'Foto grande à esquerda, texto respirando à direita.',
    photoRange: [1, 1],
    textCapacity: 900,
    grid: { columns: '3fr 2fr', rows: '1fr', areas: ['photo text'] },
    slots: [photo('photo'), text('text')],
  },
  {
    id: 'l10',
    name: 'Editorial direita',
    family: 'editorial',
    description: 'Texto à esquerda e foto à direita; inverte a leitura anterior.',
    photoRange: [1, 1],
    textCapacity: 900,
    grid: { columns: '2fr 3fr', rows: '1fr', areas: ['text photo'] },
    slots: [text('text'), photo('photo')],
  },
  {
    id: 'l11',
    name: 'Foto sobre texto',
    family: 'editorial',
    description: 'Foto panorâmica em cima e uma faixa de texto embaixo.',
    photoRange: [1, 1],
    textCapacity: 520,
    grid: { columns: '1fr', rows: '2fr 1fr', areas: ['photo', 'text'] },
    slots: [photo('photo'), text('text')],
  },
  {
    id: 'l12',
    name: 'Texto sobre foto',
    family: 'editorial',
    description: 'Abre com a memória escrita e fecha com a imagem.',
    photoRange: [1, 1],
    textCapacity: 520,
    grid: { columns: '1fr', rows: '1fr 2fr', areas: ['text', 'photo'] },
    slots: [text('text'), photo('photo')],
  },
  {
    id: 'l13',
    name: 'Carta inteira',
    family: 'letter',
    description: 'Uma carta ocupa o spread, com margem generosa e assinatura.',
    photoRange: [0, 0],
    textCapacity: 1800,
    grid: { columns: '1fr', rows: '1fr', areas: ['letter'] },
    slots: [{ id: 'letter', area: 'letter', kind: 'letter', required: true }],
  },
  {
    id: 'l14',
    name: 'Carta com foto',
    family: 'letter',
    description: 'Retrato à esquerda, carta à direita; o rosto abre a leitura.',
    photoRange: [1, 1],
    textCapacity: 1200,
    grid: { columns: '1fr 1.2fr', rows: '1fr', areas: ['photo letter'] },
    slots: [photo('photo'), { id: 'letter', area: 'letter', kind: 'letter' }],
  },
  {
    id: 'l15',
    name: 'Citação com foto',
    family: 'quiet',
    description: 'Uma frase e uma imagem pequena, com muito espaço branco.',
    photoRange: [1, 1],
    textCapacity: 240,
    grid: { columns: '1fr 2fr', rows: '1fr', areas: ['photo quote'] },
    slots: [photo('photo'), { id: 'quote', area: 'quote', kind: 'quote' }],
  },
  {
    id: 'l16',
    name: 'Panorama e duo',
    family: 'panorama',
    description: 'Panorama no topo e duas fotos de apoio embaixo.',
    photoRange: [2, 3],
    textCapacity: 0,
    grid: { columns: '1fr 1fr', rows: '1.4fr 1fr', areas: ['pano pano', 'a b'] },
    slots: [photo('pano'), photo('a'), photo('b', false)],
  },
  {
    id: 'l17',
    name: 'Retrato alto',
    family: 'portrait',
    description: 'Retrato vertical dominante e um texto curto ao lado.',
    photoRange: [1, 1],
    textCapacity: 420,
    grid: { columns: '1.2fr 1fr', rows: '1fr', areas: ['photo text'] },
    slots: [photo('photo'), text('text')],
  },
  {
    id: 'l18',
    name: 'Tira de três',
    family: 'grid',
    description: 'Três fotos em tira, com legenda corrida na base.',
    photoRange: [2, 3],
    textCapacity: 160,
    grid: { columns: 'repeat(3, 1fr)', rows: '1fr auto', areas: ['a b c', 'cap cap cap'] },
    slots: [photo('a'), photo('b'), photo('c', false), { id: 'cap', area: 'cap', kind: 'caption' }],
  },
  {
    id: 'l19',
    name: 'Tira de quatro',
    family: 'grid',
    description: 'Quatro quadros estreitos, como um fotograma de filme.',
    photoRange: [3, 4],
    textCapacity: 0,
    grid: { columns: 'repeat(4, 1fr)', rows: '1fr', areas: ['a b c d'] },
    slots: [photo('a'), photo('b'), photo('c'), photo('d', false)],
  },
  {
    id: 'l20',
    name: 'Colagem de cinco',
    family: 'collage',
    description: 'Uma foto alta e quatro menores; ritmo de mural.',
    photoRange: [4, 5],
    textCapacity: 0,
    grid: { columns: '1.4fr 1fr 1fr', rows: '1fr 1fr', areas: ['a b c', 'a d e'] },
    slots: [photo('a'), photo('b'), photo('c'), photo('d'), photo('e', false)],
  },
  {
    id: 'l21',
    name: 'Mosaico seis',
    family: 'collage',
    description: 'Seis fotos com coluna principal mais larga.',
    photoRange: [4, 6],
    textCapacity: 0,
    grid: { columns: '1.2fr 1fr 1fr', rows: '1fr 1fr', areas: ['a b c', 'd e f'] },
    slots: [photo('a'), photo('b'), photo('c'), photo('d'), photo('e'), photo('f', false)],
  },
  {
    id: 'l22',
    name: 'Linha do tempo',
    family: 'timeline',
    description: 'Data vertical à esquerda, foto e memória à direita.',
    photoRange: [1, 1],
    textCapacity: 480,
    grid: { columns: 'auto 1fr', rows: '1fr 1fr', areas: ['date photo', 'date text'] },
    slots: [{ id: 'date', area: 'date', kind: 'date' }, photo('photo'), text('text')],
  },
  {
    id: 'l23',
    name: 'Música e foto',
    family: 'music',
    description: 'Foto e faixa de áudio dividem o spread; legenda na base.',
    photoRange: [1, 1],
    textCapacity: 140,
    grid: { columns: '1fr 1fr', rows: '1fr auto', areas: ['photo audio', 'photo caption'] },
    slots: [
      photo('photo'),
      { id: 'audio', area: 'audio', kind: 'audio' },
      { id: 'caption', area: 'caption', kind: 'caption' },
    ],
  },
  {
    id: 'l24',
    name: 'Música e texto',
    family: 'music',
    description: 'Uma memória escrita e o player logo abaixo, sem foto.',
    photoRange: [0, 0],
    textCapacity: 900,
    grid: { columns: '1fr', rows: '1fr auto', areas: ['text', 'audio'] },
    slots: [text('text'), { id: 'audio', area: 'audio', kind: 'audio' }],
  },
  {
    id: 'l25',
    name: 'Abertura de capítulo',
    family: 'chapter',
    description: 'Título grande, ornamento e silêncio ao redor.',
    photoRange: [0, 0],
    textCapacity: 160,
    grid: { columns: '1fr', rows: '1fr auto', areas: ['title', 'ornament'] },
    slots: [text('title'), { id: 'ornament', area: 'ornament', kind: 'ornament' }],
  },
  {
    id: 'l26',
    name: 'Abertura com foto',
    family: 'chapter',
    description: 'Capítulo abre com uma imagem e um título curto ao lado.',
    photoRange: [1, 1],
    textCapacity: 200,
    grid: { columns: '1.4fr 1fr', rows: '1fr', areas: ['photo text'] },
    slots: [photo('photo'), text('text')],
  },
  {
    id: 'l27',
    name: 'Díptico assimétrico',
    family: 'duo',
    description: 'Uma foto grande e uma pequena, sem simetria.',
    photoRange: [2, 2],
    textCapacity: 0,
    grid: { columns: '1.6fr 1fr', rows: '1fr', areas: ['big small'] },
    slots: [photo('big'), photo('small')],
  },
  {
    id: 'l28',
    name: 'Editorial assimétrico',
    family: 'editorial',
    description: 'Foto ocupa a coluna inteira; texto e legenda à direita.',
    photoRange: [1, 1],
    textCapacity: 620,
    grid: { columns: '1fr 1.5fr', rows: '1fr auto', areas: ['photo text', 'photo caption'] },
    slots: [photo('photo'), text('text'), { id: 'caption', area: 'caption', kind: 'caption' }],
  },
  {
    id: 'l29',
    name: 'Grade com legenda',
    family: 'grid',
    description: 'Seis fotos e uma legenda única que fecha a sequência.',
    photoRange: [4, 6],
    textCapacity: 180,
    grid: {
      columns: 'repeat(3, 1fr)',
      rows: '1fr 1fr auto',
      areas: ['a b c', 'd e f', 'cap cap cap'],
    },
    slots: [
      photo('a'),
      photo('b'),
      photo('c'),
      photo('d'),
      photo('e'),
      photo('f', false),
      { id: 'cap', area: 'cap', kind: 'caption' },
    ],
  },
  {
    id: 'l30',
    name: 'Foto e título',
    family: 'portrait',
    description: 'A imagem carrega o spread; o título ancora a memória.',
    photoRange: [1, 1],
    textCapacity: 120,
    grid: { columns: '1fr', rows: '1fr auto', areas: ['photo', 'title'] },
    slots: [photo('photo'), text('title')],
  },
  {
    id: 'l31',
    name: 'Dois retratos e citação',
    family: 'quiet',
    description: 'Dois retratos lado a lado e uma frase na base.',
    photoRange: [2, 2],
    textCapacity: 200,
    grid: { columns: '1fr 1fr', rows: '1fr auto', areas: ['a b', 'quote quote'] },
    slots: [photo('a'), photo('b'), { id: 'quote', area: 'quote', kind: 'quote' }],
  },
  {
    id: 'l32',
    name: 'Três retratos e texto',
    family: 'portrait',
    description: 'Três pessoas, três fotos e uma memória que as une.',
    photoRange: [3, 3],
    textCapacity: 360,
    grid: { columns: 'repeat(3, 1fr)', rows: '1fr auto', areas: ['a b c', 'text text text'] },
    slots: [photo('a'), photo('b'), photo('c'), text('text')],
  },
  {
    id: 'l33',
    name: 'Folha de contato',
    family: 'contact',
    description: 'Nove quadros em grade 3×3, como um filme inteiro.',
    photoRange: [6, 9],
    textCapacity: 0,
    grid: {
      columns: 'repeat(3, 1fr)',
      rows: 'repeat(3, 1fr)',
      areas: ['a b c', 'd e f', 'g h i'],
    },
    slots: [
      photo('a'),
      photo('b'),
      photo('c'),
      photo('d'),
      photo('e'),
      photo('f'),
      photo('g'),
      photo('h'),
      photo('i', false),
    ],
  },
  {
    id: 'l34',
    name: 'Colofão',
    family: 'closing',
    description: 'Fecha o livro com créditos, licenças e uma última linha.',
    photoRange: [0, 0],
    textCapacity: 1200,
    grid: { columns: '1fr', rows: '1fr', areas: ['colophon'] },
    slots: [{ id: 'colophon', area: 'colophon', kind: 'letter', required: true }],
  },
];

export const LAYOUT_IDS = SPREAD_LAYOUTS.map((layout) => layout.id);

export function getLayout(id: string): SpreadLayout | undefined {
  return SPREAD_LAYOUTS.find((layout) => layout.id === id);
}

export function resolveLayout(id: string | null | undefined): SpreadLayout {
  return (id ? getLayout(id) : undefined) ?? SPREAD_LAYOUTS[0]!;
}

export function countPhotoSlots(layout: SpreadLayout): number {
  return layout.slots.filter((slot) => slot.kind === 'photo').length;
}

export function layoutFits(layout: SpreadLayout, photoCount: number): boolean {
  return photoCount >= layout.photoRange[0] && photoCount <= layout.photoRange[1];
}

export function layoutsForPhotoCount(photoCount: number): SpreadLayout[] {
  return SPREAD_LAYOUTS.filter((layout) => layoutFits(layout, photoCount));
}

/**
 * Validação usada no teste e pelo laboratório. Devolve uma lista de erros em
 * vez de lançar para o editor poder mostrar todos de uma vez.
 */
export function validateLayout(layout: SpreadLayout): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const rows = layout.grid.areas.map((row) => row.trim().split(/\s+/));
  const columns = rows[0]?.length ?? 0;

  if (!/^l\d{2}$/.test(layout.id)) errors.push(`${layout.id}: id fora do padrão lNN`);
  if (!layout.name.trim()) errors.push(`${layout.id}: nome vazio`);
  if (!layout.description.trim()) errors.push(`${layout.id}: descrição vazia`);
  if (layout.photoRange[0] < 0 || layout.photoRange[1] < layout.photoRange[0]) {
    errors.push(`${layout.id}: faixa de fotos inválida`);
  }
  if (layout.slots.length === 0) errors.push(`${layout.id}: sem slots`);
  if (rows.length === 0 || columns === 0) errors.push(`${layout.id}: grade vazia`);
  if (rows.some((row) => row.length !== columns)) {
    errors.push(`${layout.id}: linhas da grade com larguras diferentes`);
  }

  const areas = new Set(rows.flat());

  for (const slot of layout.slots) {
    if (ids.has(slot.id)) errors.push(`${layout.id}: slot duplicado ${slot.id}`);
    ids.add(slot.id);
    if (!areas.has(slot.area)) errors.push(`${layout.id}: área ${slot.area} não existe na grade`);
  }

  for (const area of areas) {
    if (!layout.slots.some((slot) => slot.area === area)) {
      errors.push(`${layout.id}: área ${area} sem slot`);
    }
  }

  const photos = countPhotoSlots(layout);
  if (photos > layout.photoRange[1]) {
    errors.push(`${layout.id}: ${photos} slots de foto acima do máximo`);
  }
  if (layout.photoRange[0] > layout.photoRange[1]) {
    errors.push(`${layout.id}: mínimo maior que o máximo`);
  }

  return errors;
}
