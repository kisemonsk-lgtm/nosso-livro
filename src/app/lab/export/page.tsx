import type { Metadata } from 'next';
import { ExportLab } from './export-lab';

export const metadata: Metadata = {
  title: 'Exportação — Nosso Livro',
  robots: { index: false, follow: false },
};

export default function ExportLabPage() {
  return <ExportLab />;
}
