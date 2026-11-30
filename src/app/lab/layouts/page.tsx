import type { Metadata } from 'next';
import { SpreadCanvas } from '@/components/spread/spread-canvas';
import { ThemeScope } from '@/components/ui';
import {
  SPREAD_LAYOUTS,
  countPhotoSlots,
  type LayoutFamily,
  type SpreadContent,
} from '@/server/layouts';
import styles from './layouts.module.css';

export const metadata: Metadata = {
  title: '34 layouts — Nosso Livro',
  robots: { index: false, follow: false },
};

const FAMILY_LABEL: Record<LayoutFamily, string> = {
  full: 'Página inteira',
  duo: 'Dípticos',
  grid: 'Grades',
  editorial: 'Editorial',
  collage: 'Colagem',
  quiet: 'Silêncio',
  timeline: 'Linha do tempo',
  letter: 'Cartas',
  portrait: 'Retratos',
  panorama: 'Panorama',
  chapter: 'Capítulos',
  music: 'Música',
  contact: 'Folha de contato',
  closing: 'Fechamento',
};

const FAMILY_ORDER = Object.keys(FAMILY_LABEL) as LayoutFamily[];

const PHOTOS = [
  {
    id: 'p1',
    alt: 'Mar ao fim da tarde',
    caption: 'Praia do Sono, 2019',
    tone: 'linear-gradient(135deg, #c98b6b, #8c3b2e)',
  },
  {
    id: 'p2',
    alt: 'Mãos segurando um café',
    caption: 'A primeira manhã na casa nova',
    tone: 'linear-gradient(135deg, #d8b08c, #7d5a44)',
  },
  {
    id: 'p3',
    alt: 'Trilha entre árvores',
    caption: 'Caminho de volta',
    tone: 'linear-gradient(135deg, #8aa37b, #3f5a3c)',
  },
  {
    id: 'p4',
    alt: 'Retrato contra a janela',
    caption: 'Marina, 2020',
    tone: 'linear-gradient(135deg, #c7b7a3, #6b5b4b)',
  },
  {
    id: 'p5',
    alt: 'Mesa posta com flores',
    caption: 'Aniversário de trinta',
    tone: 'linear-gradient(135deg, #d9a6a0, #8f4e4a)',
  },
  {
    id: 'p6',
    alt: 'Céu de fim de dia',
    caption: 'O último verão',
    tone: 'linear-gradient(135deg, #e3b07a, #8b5b6b)',
  },
  {
    id: 'p7',
    alt: 'Pés na água',
    caption: 'Sem pressa',
    tone: 'linear-gradient(135deg, #8fb9c9, #356b7d)',
  },
  {
    id: 'p8',
    alt: 'Caderno aberto',
    caption: 'Rascunhos de uma carta',
    tone: 'linear-gradient(135deg, #d9cfb8, #7d725c)',
  },
  {
    id: 'p9',
    alt: 'Luz acesa na sala',
    caption: 'Casa',
    tone: 'linear-gradient(135deg, #d8a45f, #5c3a2e)',
  },
];

const SAMPLE: SpreadContent = {
  photos: PHOTOS,
  title: 'O verão em que aprendemos a ficar',
  body: 'A casa tinha uma varanda pequena e um ventilador que rangia. A gente acordava cedo sem precisar de despertador, tomava café olhando o mar e deixava o dia acontecer. Não havia plano melhor do que esse.',
  caption: 'Praia do Sono, janeiro de 2019 · foto de Marina',
  date: '2019',
  quote: {
    text: 'Ficar também é uma forma de ir embora com alguém.',
    attribution: 'Marina',
  },
  letter: {
    title: 'Para você, que ficou',
    body: 'Se um dia você abrir este livro sem mim por perto, quero que saiba que a casa era pequena, mas cabia tudo. Cabia o café das seis, o barulho do mar, a sua risada na cozinha e o meu medo de que aquilo acabasse. Não acabou: virou página.\n\nObrigado por ficar nos dias em que eu queria correr. Obrigado por rir quando eu levava tudo a sério demais. Este livro é o que sobrou do verão — e é tudo.',
  },
  audio: { title: 'Tarde na varanda', subtitle: 'faixa 03 · 2:14' },
};

export default function LayoutsLabPage() {
  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório · Etapa 4</p>
        <h1 className={styles.title}>
          34 <em>layouts</em>
        </h1>
        <p className={styles.lede}>
          Cada spread é um contrato de dados, não um componente descartável. A mesma peça serve ao
          laboratório, ao editor e ao álbum publicado.
        </p>
        <dl className={styles.stats}>
          <div>
            <dt>layouts</dt>
            <dd>{SPREAD_LAYOUTS.length}</dd>
          </div>
          <div>
            <dt>famílias</dt>
            <dd>{FAMILY_ORDER.length}</dd>
          </div>
          <div>
            <dt>fotos por spread</dt>
            <dd>0–9</dd>
          </div>
          <div>
            <dt>texto</dt>
            <dd>até 1.800 caracteres</dd>
          </div>
        </dl>
        <nav className={styles.nav} aria-label="Famílias de layout">
          {FAMILY_ORDER.map((family) => (
            <a key={family} href={`#${family}`}>
              {FAMILY_LABEL[family]}
            </a>
          ))}
        </nav>
      </header>

      {FAMILY_ORDER.map((family) => {
        const layouts = SPREAD_LAYOUTS.filter((layout) => layout.family === family);
        if (layouts.length === 0) return null;

        return (
          <section key={family} id={family} className={styles.section}>
            <div className={styles.sectionHead}>
              <h2>{FAMILY_LABEL[family]}</h2>
              <span>{layouts.length} layouts</span>
            </div>
            <div className={styles.grid}>
              {layouts.map((layout) => (
                <article key={layout.id} className={styles.card}>
                  <SpreadCanvas layout={layout} content={SAMPLE} />
                  <div className={styles.meta}>
                    <div className={styles.metaHead}>
                      <span className={styles.id}>{layout.id}</span>
                      <h3>{layout.name}</h3>
                    </div>
                    <p className={styles.description}>{layout.description}</p>
                    <ul className={styles.facts}>
                      <li>
                        {layout.photoRange[0] === layout.photoRange[1]
                          ? `${layout.photoRange[0]} foto${layout.photoRange[0] === 1 ? '' : 's'}`
                          : `${layout.photoRange[0]}–${layout.photoRange[1]} fotos`}
                      </li>
                      <li>{countPhotoSlots(layout)} slots de imagem</li>
                      <li>
                        {layout.textCapacity === 0
                          ? 'sem texto'
                          : `até ${layout.textCapacity} caracteres`}
                      </li>
                    </ul>
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      })}

      <footer className={styles.footer}>
        <p>
          Registro em <code>src/server/layouts.ts</code>; renderizador em{' '}
          <code>src/components/spread</code>. Todos os 34 layouts são validados por teste.
        </p>
      </footer>
    </ThemeScope>
  );
}
