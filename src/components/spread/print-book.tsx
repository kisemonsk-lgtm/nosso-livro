import type { PersonRole } from '@/server/domain';
import { resolveLayout } from '@/server/layouts';
import type { BookView } from '@/server/services/book-service';
import { ThemeScope } from '@/components/ui';
import { bookSpreadToContent } from './book-content';
import { PrintButton } from './print-button';
import { SpreadCanvas } from './spread-canvas';
import styles from './print-book.module.css';

export interface PrintBookPerson {
  name: string;
  role: PersonRole;
  relation: string | null;
}

export interface PrintBookProps {
  book: BookView;
  albumTitle?: string | null;
  people?: PrintBookPerson[];
  aiNotice?: string | null;
  backHref?: string;
  notice?: string | null;
}

function roleLabel(role: PersonRole): string {
  switch (role) {
    case 'CREATOR':
      return 'criador';
    case 'PARTNER':
      return 'parceiro';
    case 'HONOREE':
      return 'homenageado';
    default:
      return 'participante';
  }
}

export function PrintBook({
  book,
  albumTitle,
  people = [],
  aiNotice,
  backHref,
  notice,
}: PrintBookProps) {
  const title = albumTitle ?? book.title ?? 'Nosso livro';
  const tracks = new Map<string, { title: string; subtitle: string | null; license: string }>();

  for (const spread of book.spreads) {
    if (spread.audio) {
      tracks.set(spread.audio.albumTrackId, {
        title: spread.audio.title,
        subtitle: spread.audio.subtitle,
        license: spread.audio.license,
      });
    }
  }

  return (
    <ThemeScope theme={book.themeKey} className={styles.page}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarMain}>
          {backHref ? (
            <a className={styles.back} href={backHref}>
              Voltar
            </a>
          ) : null}
          <p className={styles.eyebrow}>Versão de impressão</p>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.hint}>
            Use “Imprimir / Salvar como PDF”. Cada spread ocupa uma página 4:3, sem menus.
          </p>
        </div>
        <PrintButton className={styles.printButton} />
      </div>

      {notice ? <p className={styles.notice}>{notice}</p> : null}

      <section className={`${styles.sheet} ${styles.cover}`}>
        <p className={styles.coverEyebrow}>Nosso Livro</p>
        <h2 className={styles.coverTitle}>{title}</h2>
        <p className={styles.coverStats}>
          {book.stats.spreads} spreads · {book.stats.photos} fotos · {book.stats.letters} textos
          {book.stats.tracks > 0 ? ` · ${book.stats.tracks} faixas` : ''}
        </p>
        {people.length > 0 ? (
          <p className={styles.coverPeople}>{people.map((person) => person.name).join(' · ')}</p>
        ) : null}
        <p className={styles.coverFoot}>Feito no Nosso Livro</p>
      </section>

      {book.spreads.length === 0 ? (
        <section className={`${styles.sheet} ${styles.messageSheet}`}>
          <p>Este livro ainda não tem spreads salvos.</p>
        </section>
      ) : (
        book.spreads.map((spread) => {
          const layout = resolveLayout(spread.layoutId);
          return (
            <section
              key={spread.id}
              className={styles.sheet}
              aria-label={`Spread ${spread.index + 1}`}
            >
              <SpreadCanvas
                layout={layout}
                content={bookSpreadToContent(spread)}
                theme={book.themeKey}
                className={styles.canvas}
                loading="eager"
              />
            </section>
          );
        })
      )}

      <section className={`${styles.sheet} ${styles.credits}`}>
        <p className={styles.coverEyebrow}>Créditos</p>
        <h2 className={styles.creditsTitle}>{title}</h2>

        {people.length > 0 ? (
          <>
            <h3 className={styles.creditsHeading}>Pessoas</h3>
            <ul className={styles.creditsList}>
              {people.map((person, index) => (
                <li key={`${person.name}-${index}`}>
                  <strong>{person.name}</strong> · {roleLabel(person.role)}
                  {person.relation ? ` · ${person.relation}` : ''}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {tracks.size > 0 ? (
          <>
            <h3 className={styles.creditsHeading}>Música</h3>
            <ul className={styles.creditsList}>
              {[...tracks.entries()].map(([id, track]) => (
                <li key={id}>
                  <strong>{track.title}</strong>
                  {track.subtitle ? ` · ${track.subtitle}` : ''}
                  {track.license ? ` · ${track.license}` : ''}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {aiNotice ? <p className={styles.aiNotice}>{aiNotice}</p> : null}

        <p className={styles.creditsFoot}>
          Este livro foi criado no Nosso Livro. O link é pessoal: compartilhe apenas com quem deve
          ler.
        </p>
      </section>
    </ThemeScope>
  );
}
