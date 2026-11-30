import type { Metadata } from 'next';
import { ComposeLab } from './compose-lab';

export const metadata: Metadata = {
  title: 'Auto-composição — Nosso Livro',
  robots: { index: false, follow: false },
};

export default function ComposeLabPage() {
  return <ComposeLab />;
}
