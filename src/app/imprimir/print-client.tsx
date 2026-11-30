'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { PrintBook } from '@/components/spread/print-book';
import { Alert, Button, Field, Input, Spinner, ThemeScope } from '@/components/ui';
import type { BookView } from '@/server/services/book-service';
import {
  clearLocationHash,
  hashCredentialsFromLocation,
  parseEditLink,
  readStoredCredentials,
  storeCredentials,
  type Credentials,
} from '@/app/criar/api';
import styles from './print.module.css';

interface ApiErrorPayload {
  message?: string;
  error?: string;
}

async function readError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as ApiErrorPayload;
    return payload.message ?? payload.error ?? `Erro ${response.status}.`;
  } catch {
    return `Erro ${response.status}.`;
  }
}

export function PrintClient() {
  const [book, setBook] = useState<BookView | null>(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (creds: Credentials) => {
    setBusy(true);
    setError(null);

    try {
      const response = await fetch(`/api/v1/albums/${encodeURIComponent(creds.albumId)}/book`, {
        headers: { authorization: `Bearer ${creds.editToken}` },
        cache: 'no-store',
      });

      if (!response.ok) {
        setError(await readError(response));
        return;
      }

      const data = (await response.json()) as { book: BookView };
      setBook(data.book);
      storeCredentials(creds);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Falha de rede ao ler o livro para impressão.',
      );
    } finally {
      setBusy(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const fromHash = hashCredentialsFromLocation();
    if (fromHash) {
      clearLocationHash();
      void load(fromHash);
      return;
    }

    const stored = readStoredCredentials();
    if (stored) {
      void load(stored);
      return;
    }

    setLoading(false);
  }, [load]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseEditLink(link);
    if (!parsed) {
      setError('Link inválido. Use o link de edição com #editar=<albumId>.<editToken>.');
      return;
    }

    void load(parsed);
  }

  if (loading) {
    return (
      <main className={styles.center}>
        <Spinner label="Lendo o livro para impressão…" />
      </main>
    );
  }

  if (book) {
    return (
      <PrintBook
        book={book}
        albumTitle={book.title}
        backHref="/criar"
        notice={
          book.mode === 'stored'
            ? null
            : 'Esta é uma prévia em memória. Componha o livro para que a impressão use os spreads salvos.'
        }
      />
    );
  }

  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Impressão e PDF</p>
        <h1 className={styles.title}>
          Abra o livro <em>no papel</em>
        </h1>
        <p className={styles.lede}>
          Cole o link de edição para carregar o livro salvo. A versão de impressão usa os mesmos
          spreads da leitura, com uma página 4:3 por spread e sem menus.
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="print-link">
        <h2 id="print-link" className={styles.panelTitle}>
          Link de edição
        </h2>
        {error ? (
          <Alert tone="danger" className={styles.message}>
            {error}
          </Alert>
        ) : null}
        <form className={styles.form} onSubmit={submit}>
          <Field
            id="print-edit-link"
            label="Link de edição"
            hint="Formato: /criar#editar=<albumId>.<editToken>. O token fica no fragmento e não é enviado ao servidor."
          >
            <Input
              id="print-edit-link"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder="https://…/criar#editar=…"
              autoComplete="off"
            />
          </Field>
          <div className={styles.actions}>
            <Button type="submit" loading={busy} disabled={busy}>
              Abrir impressão
            </Button>
            <a className={styles.link} href="/criar">
              Voltar para a criação
            </a>
          </div>
        </form>
      </section>

      <footer className={styles.footer}>
        <p>
          Para salvar em PDF, escolha “Salvar como PDF” no diálogo de impressão. O arquivo é gerado
          pelo navegador, sem enviar o livro a um serviço externo.
        </p>
      </footer>
    </ThemeScope>
  );
}
