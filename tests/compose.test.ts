import { describe, expect, it } from 'vitest';
import {
  composeAlbum,
  mulberry32,
  photoOrientation,
  seedFromString,
  takeText,
  type ComposeAlbumInput,
} from '@/server/compose';
import { layoutFits, resolveLayout, type SpreadPhoto } from '@/server/layouts';

const PHOTOS: SpreadPhoto[] = Array.from({ length: 14 }, (_, index) => ({
  id: `p${index + 1}`,
  alt: `Foto ${index + 1}`,
  caption: `Legenda ${index + 1}`,
  width: index % 4 === 0 ? 2400 : 1200,
  height: index % 4 === 0 ? 900 : 1600,
}));

const INPUT: ComposeAlbumInput = {
  title: 'Nosso começo',
  sections: [
    {
      id: 's1',
      title: 'O verão',
      date: '2019',
      photos: PHOTOS.slice(0, 6),
      text: 'A casa tinha uma varanda pequena e um ventilador que rangia. A gente acordava cedo sem precisar de despertador, tomava café olhando o mar e deixava o dia acontecer. Não havia plano melhor do que esse. '.repeat(
        8,
      ),
    },
    {
      id: 's2',
      title: 'A casa',
      photos: PHOTOS.slice(6, 11),
      quote: {
        text: 'Ficar também é uma forma de ir embora com alguém.',
        attribution: 'Marina',
      },
    },
    {
      id: 's3',
      title: 'Depois',
      photos: PHOTOS.slice(11, 14),
      letter:
        'Se um dia você abrir este livro, quero que saiba que a casa era pequena, mas cabia tudo.',
    },
  ],
  closing: { title: 'Colofão', body: 'Feito com cuidado, entre o mar e a casa.' },
};

describe('PRNG e texto', () => {
  it('é determinístico e independente de Math.random', () => {
    const a = mulberry32(seedFromString('ana'));
    const b = mulberry32(seedFromString('ana'));
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seedFromString('ana')).not.toBe(seedFromString('bruno'));
  });

  it('corta texto no espaço e preserva o restante', () => {
    const { piece, rest } = takeText('uma frase curta para cortar no limite', 18);
    expect(piece.endsWith(' ')).toBe(false);
    expect(piece).toBe('uma frase curta');
    expect(rest).toBe('para cortar no limite');
    expect(takeText('  ', 10)).toEqual({ piece: '', rest: '' });
    expect(takeText('texto', 0)).toEqual({ piece: '', rest: 'texto' });
  });

  it('classifica orientação das fotos', () => {
    expect(photoOrientation([{ id: 'a', alt: 'a', width: 2400, height: 900 }])).toBe('panorama');
    expect(photoOrientation([{ id: 'a', alt: 'a', width: 900, height: 1600 }])).toBe('portrait');
    expect(photoOrientation([{ id: 'a', alt: 'a', width: 1000, height: 1000 }])).toBe('square');
    expect(photoOrientation([])).toBe('mixed');
  });
});

describe('composeAlbum', () => {
  it('é reprodutível para a mesma seed', () => {
    const first = composeAlbum(INPUT, { seed: 'ana' });
    const second = composeAlbum(INPUT, { seed: 'ana' });
    expect(second).toEqual(first);
  });

  it('muda o miolo quando a seed muda, sem perder a abertura e o fechamento', () => {
    const ana = composeAlbum(INPUT, { seed: 'ana' });
    const bruno = composeAlbum(INPUT, { seed: 'bruno' });

    expect(ana.spreads[0]?.role).toBe('opening');
    expect(ana.spreads.at(-1)?.layoutId).toBe('l34');
    expect(bruno.spreads.at(-1)?.layoutId).toBe('l34');
    expect(ana.spreads.map((spread) => spread.layoutId)).not.toEqual(
      bruno.spreads.map((spread) => spread.layoutId),
    );
  });

  it('usa cada foto exatamente uma vez', () => {
    const album = composeAlbum(INPUT, { seed: 'ana' });
    const used = album.spreads.flatMap((spread) => spread.photos.map((photo) => photo.id));

    expect(used).toHaveLength(PHOTOS.length);
    expect([...used].sort()).toEqual(PHOTOS.map((photo) => photo.id).sort());
  });

  it('não repete o layout vizinho', () => {
    const album = composeAlbum(INPUT, { seed: 'ana' });

    for (let index = 1; index < album.spreads.length; index += 1) {
      expect(album.spreads[index]?.layoutId).not.toBe(album.spreads[index - 1]?.layoutId);
    }
    expect(album.warnings).not.toContain('adjacent_repeat');
  });

  it('respeita faixa de fotos e capacidade de texto de cada layout', () => {
    const album = composeAlbum(INPUT, { seed: 'ana' });

    for (const spread of album.spreads) {
      const layout = resolveLayout(spread.layoutId);
      expect(layoutFits(layout, spread.photos.length), spread.id).toBe(true);
      expect((spread.text?.length ?? 0) <= layout.textCapacity, spread.id).toBe(true);
      expect((spread.letter?.length ?? 0) <= layout.textCapacity, spread.id).toBe(true);
      expect((spread.quote?.text.length ?? 0) <= layout.textCapacity, spread.id).toBe(true);
    }
  });

  it('cria páginas de capítulo para seções com título', () => {
    const album = composeAlbum(INPUT, { seed: 'ana' });
    const chapters = album.spreads.filter((spread) => spread.role === 'chapter');

    expect(chapters).toHaveLength(3);
    expect(chapters.map((spread) => spread.title)).toEqual(['O verão', 'A casa', 'Depois']);

    for (const chapter of chapters) {
      const layout = resolveLayout(chapter.layoutId);
      expect(
        layout.slots.some((slot) => slot.kind === 'text'),
        chapter.id,
      ).toBe(true);
      expect((chapter.title?.length ?? 0) <= layout.textCapacity, chapter.id).toBe(true);
    }
  });

  it('distribui texto longo em spreads de carta sem perder conteúdo', () => {
    const text = 'Uma memória muito longa. '.repeat(100).trim();
    const album = composeAlbum(
      {
        title: 'Longo',
        sections: [{ id: 's1', photos: [PHOTOS[0]!], text }],
      },
      { seed: 'ana' },
    );

    const composedText = album.spreads
      .flatMap((spread) => [spread.text ?? '', spread.letter ?? ''])
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    expect(composedText.length).toBeGreaterThanOrEqual(text.length - 2);
    expect(album.spreads.some((spread) => spread.layoutId === 'l13')).toBe(true);
  });

  it('devolve álbum vazio com aviso explícito', () => {
    const album = composeAlbum({ sections: [] });
    expect(album.spreads).toEqual([]);
    expect(album.warnings).toContain('empty_album');
  });

  it('trunca quando passa do limite de spreads', () => {
    const album = composeAlbum(INPUT, { seed: 'ana', maxSpreads: 2 });
    expect(album.spreads).toHaveLength(2);
    expect(album.stats.truncated).toBe(true);
    expect(album.warnings).toContain('truncated');
  });

  it('expõe estatísticas coerentes', () => {
    const album = composeAlbum(INPUT, { seed: 'ana' });
    expect(album.stats.spreads).toBe(album.spreads.length);
    expect(album.stats.photos).toBe(PHOTOS.length);
    expect(album.stats.textCharacters).toBeGreaterThan(0);
    expect(album.stats.families.length).toBeGreaterThan(1);
  });
});
