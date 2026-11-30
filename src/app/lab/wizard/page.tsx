import type { Metadata } from 'next';
import { WizardLab } from './wizard-lab';

export const metadata: Metadata = {
  title: 'Wizard de criação — Nosso Livro',
  robots: { index: false, follow: false },
};

export default function WizardLabPage() {
  return <WizardLab />;
}
