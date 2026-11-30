import type { Metadata } from 'next';
import { TrustLab } from './trust-lab';

export const metadata: Metadata = {
  title: 'Confiança — laboratório',
  robots: { index: false, follow: false },
};

export default function TrustLabPage() {
  return <TrustLab />;
}
