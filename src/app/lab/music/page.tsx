import type { Metadata } from 'next';
import { MusicLab } from './music-lab';

export const metadata: Metadata = {
  title: 'Música do livro — Nosso Livro',
  robots: { index: false, follow: false },
};

export default function MusicLabPage() {
  return <MusicLab />;
}
