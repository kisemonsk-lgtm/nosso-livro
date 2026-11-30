import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PrintBook } from '@/components/spread/print-book';
import { getPublicationService } from '@/server/context';
import { NotFoundError } from '@/server/errors';
import type { PublicationView } from '@/server/services/publication-service';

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

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const publication = await getPublication(token);

  return {
    title: publication
      ? `${publication.album.title ?? 'Nosso livro'} — impressão`
      : 'Livro não encontrado — Nosso Livro',
    robots: { index: false, follow: false },
  };
}

export default async function PublicPrintPage({ params }: PageProps) {
  const { token } = await params;
  const publication = await getPublication(token);
  if (!publication) notFound();

  return (
    <PrintBook
      book={publication.book}
      albumTitle={publication.album.title}
      people={publication.people}
      aiNotice={publication.aiAssisted.notice}
      backHref={`/a/${token}`}
    />
  );
}
