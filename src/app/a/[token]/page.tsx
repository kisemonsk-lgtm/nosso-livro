import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { bookSpreadToContent } from '@/components/spread/book-content';
import { SpreadCanvas } from '@/components/spread/spread-canvas';
import { ThemeScope } from '@/components/ui';
import { NotFoundError } from '@/server/errors';
import { resolveLayout } from '@/server/layouts';
import { getPublicationService } from '@/server/context';
import type { PublicationView } from '@/server/services/publication-service';
import styles from './public.module.css';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type PageProps = { params: Promise<{ token: string }> };

const getPublication = cache(async (token: string): Promise<PublicationView | null> => {
  try {
    return await getPublicationService().getByToken(token);
  } catch (error) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
});

function formatDate(value: string | null, locale: string): string {
  if (!value) return '';
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date(value));
  } catch {
    return value;
  }
}

function peopleLabel(publication: PublicationView): string {
  const creators = publication.people
    .filter((person) => person.role === 'CREATOR')
    .map((person) => person.name);
  if (creators.length === 0) return 'Um livro do Nosso Livro';
  if (creators.length === 1) return `Um livro de ${creators[0]}`;
  return `Um livro de ${creators.slice(0, -1).join(', ')} e ${creators.at(-1)}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const publication = await getPublication(token);

  if (!publication) {
    return {
      title: 'Livro não encontrado — Nosso Livro',
      robots: { index: false, follow: false },
    };
  }

  const title = publication.album.title ?? 'Nosso livro';
  return {
    title: `${title} — Nosso Livro`,
    description: `${peopleLabel(publication)}. ${publication.book.stats.spreads} spreads, ${publication.book.stats.photos} fotos e ${publication.book.stats.letters} textos.`,
    robots: { index: false, follow: false },
  };
}

export default async function PublicBookPage({ params }: PageProps) {
  const { token } = await params;
  const publication = await getPublication(token);
  if (!publication) notFound();

  const { album, book, people, aiAssisted } = publication;
  const published = formatDate(album.publishedAt, album.locale);

  return (
    <ThemeScope theme={album.themeKey} className={styles.page}>
      <a className={styles.skip} href="#livro">
        Ir para o livro
      </a>

      <header className={styles.hero}>
        <p className={styles.eyebrow}>{peopleLabel(publication)}</p>
        <h1 className={styles.title}>{album.title ?? 'Nosso livro'}</h1>
        <p className={styles.lede}>
          {book.stats.spreads} spreads · {book.stats.photos} fotos · {book.stats.letters} textos
          {book.stats.tracks > 0 ? ` · ${book.stats.tracks} faixas` : ''}
        </p>
        {published ? <p className={styles.meta}>Publicado em {published}</p> : null}
      </header>

      <main id="livro" className={styles.book} aria-label="Livro">
        {book.spreads.length === 0 ? (
          <p className={styles.empty}>
            Este livro ainda não tem páginas. Quem enviou o link precisa compor o livro antes de
            compartilhar.
          </p>
        ) : (
          book.spreads.map((spread) => {
            const layout = resolveLayout(spread.layoutId);
            const layoutHasAudio = layout.slots.some((slot) => slot.kind === 'audio');
            return (
              <article key={spread.id} className={styles.spread}>
                <h2 className={styles.visuallyHidden}>
                  Spread {spread.index + 1} · {layout.name}
                </h2>
                <SpreadCanvas
                  layout={layout}
                  content={bookSpreadToContent(spread)}
                  theme={album.themeKey}
                />
                {spread.audio && !layoutHasAudio ? (
                  <div className={styles.audio}>
                    {spread.audio.url ? (
                      <audio
                        controls
                        preload="none"
                        src={spread.audio.url}
                        aria-label={`Ouvir ${spread.audio.title}`}
                      />
                    ) : (
                      <p className={styles.audioMissing}>Áudio indisponível neste momento.</p>
                    )}
                    <p className={styles.audioMeta}>
                      {spread.audio.title}
                      {spread.audio.subtitle ? ` · ${spread.audio.subtitle}` : ''}
                      {spread.audio.license ? ` · ${spread.audio.license}` : ''}
                      {spread.audio.licenseUrl ? (
                        <>
                          {' · '}
                          <a href={spread.audio.licenseUrl} target="_blank" rel="noreferrer">
                            ver licença
                          </a>
                        </>
                      ) : null}
                    </p>
                  </div>
                ) : null}
                {spread.letter?.aiAssisted ? (
                  <p className={styles.aiBadge}>
                    Texto escrito com assistência de IA e revisado pelo criador.
                  </p>
                ) : null}
              </article>
            );
          })
        )}
      </main>

      {aiAssisted.notice ? (
        <aside className={styles.aiNotice} aria-label="Aviso de uso de inteligência artificial">
          <p>{aiAssisted.notice}</p>
        </aside>
      ) : null}

      {people.length > 0 ? (
        <section className={styles.people} aria-labelledby="pessoas">
          <h2 id="pessoas" className={styles.sectionTitle}>
            Quem faz parte
          </h2>
          <ul>
            {people.map((person, index) => (
              <li key={`${person.name}-${index}`}>
                <strong>{person.name}</strong>
                <span>
                  {person.role === 'CREATOR'
                    ? 'criador'
                    : person.role === 'PARTNER'
                      ? 'parceiro'
                      : person.role === 'HONOREE'
                        ? 'homenageado'
                        : 'participante'}
                  {person.relation ? ` · ${person.relation}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className={styles.footer}>
        <p>
          Este livro foi criado no <strong>Nosso Livro</strong>. O link é pessoal: compartilhe
          apenas com quem deve ler. <a href={`/a/${token}/imprimir`}>Imprimir / PDF</a>
        </p>
        <p>
          <a href={`/a/${token}/denunciar`}>Denunciar conteúdo</a> ·{' '}
          <a href="/confianca">Privacidade, IA e retenção</a>
        </p>
      </footer>
    </ThemeScope>
  );
}
