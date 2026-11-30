import type { Metadata } from 'next';
import { WritingLab } from './writing-lab';

export const metadata: Metadata = {
  title: 'Escrita assistida — Nosso Livro',
  robots: { index: false, follow: false },
};

export default function WritingLabPage() {
  return <WritingLab />;
}
