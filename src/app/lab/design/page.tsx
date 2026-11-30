import type { Metadata } from 'next';
import { DesignShowcase } from './design-showcase';

export const metadata: Metadata = {
  title: 'Design system — Nosso Livro',
  robots: { index: false, follow: false },
};

export default function DesignLabPage() {
  return <DesignShowcase />;
}
