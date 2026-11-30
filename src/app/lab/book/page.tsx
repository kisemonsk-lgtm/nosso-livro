import type { Metadata } from 'next';
import { BookLab } from './book-lab';

export const metadata: Metadata = {
  title: 'Engine do livro — Nosso Livro',
  robots: { index: false, follow: false },
};

export default function BookLabPage() {
  return <BookLab />;
}
