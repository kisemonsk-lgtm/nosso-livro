import type { Metadata } from 'next';
import { CreateWizard } from './wizard';

export const metadata: Metadata = {
  title: 'Criar um livro — Nosso Livro',
  description:
    'Criação guiada de um livro digital: história, pessoas, fotos, memórias, música e livro.',
  robots: { index: false, follow: false },
};

export default function CreatePage() {
  return <CreateWizard />;
}
