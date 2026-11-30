import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SpreadCanvas } from '@/components/spread/spread-canvas';
import {
  LAYOUT_IDS,
  SPREAD_LAYOUTS,
  countPhotoSlots,
  getLayout,
  layoutFits,
  layoutsForPhotoCount,
  resolveLayout,
  validateLayout,
  type SpreadContent,
} from '@/server/layouts';

const CONTENT: SpreadContent = {
  photos: Array.from({ length: 9 }, (_, index) => ({
    id: `p${index}`,
    alt: `Foto ${index + 1}`,
    caption: `Legenda ${index + 1}`,
    tone: 'linear-gradient(135deg, #c98b6b, #8c3b2e)',
  })),
  title: 'O verão em que aprendemos a ficar',
  body: 'Uma memória escrita para ocupar o spread com texto suficiente para o teste.',
  caption: 'Praia do Sono, 2019',
  date: '2019',
  quote: { text: 'Ficar também é uma forma de ir embora com alguém.', attribution: 'Marina' },
  letter: { title: 'Para você', body: 'Se um dia você abrir este livro, quero que saiba.' },
  audio: { title: 'Tarde na varanda', subtitle: 'faixa 03' },
};

describe('registro de layouts', () => {
  it('tem exatamente 34 layouts com ids únicos', () => {
    expect(SPREAD_LAYOUTS).toHaveLength(34);
    expect(new Set(LAYOUT_IDS).size).toBe(34);
    expect(LAYOUT_IDS[0]).toBe('l01');
    expect(LAYOUT_IDS.at(-1)).toBe('l34');
  });

  it('valida todos sem erro de grade, slots ou faixa de fotos', () => {
    for (const layout of SPREAD_LAYOUTS) {
      expect(validateLayout(layout), layout.id).toEqual([]);
    }
  });

  it('resolve id desconhecido para o primeiro layout', () => {
    expect(resolveLayout('l09').id).toBe('l09');
    expect(resolveLayout('inexistente').id).toBe('l01');
    expect(resolveLayout(null).id).toBe('l01');
    expect(getLayout('l34')?.name).toBe('Colofão');
  });

  it('filtra por quantidade de fotos', () => {
    expect(layoutsForPhotoCount(0).map((layout) => layout.id)).toEqual([
      'l13',
      'l24',
      'l25',
      'l34',
    ]);
    expect(layoutsForPhotoCount(9).map((layout) => layout.id)).toEqual(['l33']);
    expect(layoutFits(getLayout('l05')!, 2)).toBe(true);
    expect(layoutFits(getLayout('l05')!, 4)).toBe(false);
  });

  it('conta slots de foto de cada layout', () => {
    expect(countPhotoSlots(getLayout('l01')!)).toBe(1);
    expect(countPhotoSlots(getLayout('l33')!)).toBe(9);
    expect(countPhotoSlots(getLayout('l13')!)).toBe(0);
  });

  it('detecta área sem slot e slot fora da grade', () => {
    const base = getLayout('l03')!;
    const broken = {
      ...base,
      slots: [...base.slots, { id: 'extra', area: 'fora', kind: 'text' as const }],
    };

    expect(validateLayout(broken).join(' ')).toContain('fora');
  });
});

describe('SpreadCanvas', () => {
  it('renderiza os 34 layouts sem quebrar', () => {
    for (const layout of SPREAD_LAYOUTS) {
      const html = renderToStaticMarkup(<SpreadCanvas layout={layout} content={CONTENT} />);

      expect(html, layout.id).toContain(`data-layout="${layout.id}"`);
      expect(html, layout.id).not.toContain('undefined');
      expect(html, layout.id).toContain(`data-family="${layout.family}"`);

      const photoCount = (html.match(/role="img"/g) ?? []).length;
      expect(photoCount, layout.id).toBe(countPhotoSlots(layout));
    }
  });

  it('mostra texto, carta, citação, data e áudio conforme os slots', () => {
    const text = renderToStaticMarkup(
      <SpreadCanvas layout={getLayout('l09')!} content={CONTENT} />,
    );
    expect(text).toContain('O verão em que aprendemos a ficar');
    expect(text).toContain('Uma memória escrita');

    const letter = renderToStaticMarkup(
      <SpreadCanvas layout={getLayout('l13')!} content={CONTENT} />,
    );
    expect(letter).toContain('Se um dia você abrir este livro');

    const quote = renderToStaticMarkup(
      <SpreadCanvas layout={getLayout('l15')!} content={CONTENT} />,
    );
    expect(quote).toContain('Ficar também é uma forma');

    const date = renderToStaticMarkup(
      <SpreadCanvas layout={getLayout('l22')!} content={CONTENT} />,
    );
    expect(date).toContain('2019');

    const audio = renderToStaticMarkup(
      <SpreadCanvas layout={getLayout('l23')!} content={CONTENT} />,
    );
    expect(audio).toContain('Tarde na varanda');
    expect(audio).toContain('faixa');
  });

  it('aplica o tema e mantém a grade declarada', () => {
    const html = renderToStaticMarkup(
      <SpreadCanvas layout={getLayout('l06')!} content={CONTENT} theme="noite" />,
    );

    expect(html).toContain('--paper:#17181c');
    expect(html).toContain('grid-template-areas:&quot;a b&quot; &quot;a c&quot;');
  });
});
