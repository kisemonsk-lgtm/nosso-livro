import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Nosso Livro',
  description: 'Histórias que viram livro: fotos, cartas, música e memória.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
