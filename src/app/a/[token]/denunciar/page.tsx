import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ThemeScope } from '@/components/ui';
import { getPublicationService } from '@/server/context';
import { NotFoundError } from '@/server/errors';
import type { PublicationAlbumView } from '@/server/services/publication-service';
import { ReportForm } from './report-form';
import styles from './report.module.css';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type PageProps = { params: Promise<{ token: string }> };

const getAlbum = cache(async (token: string): Promise<PublicationAlbumView | null> => {
  try {
    return await getPublicationService().albumByToken(token);
  } catch (error) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const album = await getAlbum(token);

  return {
    title: album ? `Denunciar conteúdo — ${album.title ?? 'Nosso livro'}` : 'Livro não encontrado',
    robots: { index: false, follow: false },
  };
}

export default async function ReportPage({ params }: PageProps) {
  const { token } = await params;
  const album = await getAlbum(token);
  if (!album) notFound();

  return (
    <ThemeScope theme={album.themeKey} className={styles.page}>
      <header className={styles.header}>
        <a className={styles.back} href={`/a/${token}`}>
          ← Voltar para o livro
        </a>
        <p className={styles.eyebrow}>Denúncia de conteúdo</p>
        <h1 className={styles.title}>
          Algo neste livro <em>não deveria estar aqui?</em>
        </h1>
        <p className={styles.lede}>
          Você pode apontar um problema no livro “{album.title ?? 'Nosso livro'}” sem criar conta. A
          denúncia vai para quem criou o livro, que pode corrigir a página ou despublicar o link.
        </p>
      </header>

      <ReportForm token={token} albumTitle={album.title} />

      <footer className={styles.footer}>
        <p>
          Não pedimos nome, e-mail, telefone ou IP. Evite incluir dados pessoais de terceiros na
          descrição. Se o problema envolver risco imediato, procure também o canal competente.
        </p>
        <p>
          <a href="/confianca">Como o Nosso Livro cuida de privacidade e conteúdo</a>
        </p>
      </footer>
    </ThemeScope>
  );
}
