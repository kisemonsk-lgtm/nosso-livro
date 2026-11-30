import type { Metadata } from 'next';
import { PublicationLab } from './publication-lab';

export const metadata: Metadata = {
  title: 'Publicação — Nosso Livro',
  robots: { index: false, follow: false },
};

export default function PublicationLabPage() {
  return <PublicationLab />;
}
