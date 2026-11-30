import type { Metadata } from 'next';
import { RetrospectiveLab } from './retrospective-lab';

export const metadata: Metadata = {
  title: 'Retrospectiva — Nosso Livro',
  robots: { index: false, follow: false },
};

export default function RetrospectiveLabPage() {
  return <RetrospectiveLab />;
}
