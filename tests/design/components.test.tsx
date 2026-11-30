import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  Dialog,
  Field,
  Input,
  ThemeScope,
  fieldDescribedBy,
} from '@/components/ui';

describe('Button', () => {
  it('renderiza variante, tamanho e estado de carregamento', () => {
    const html = renderToStaticMarkup(
      <Button variant="danger" size="lg" loading>
        Apagar
      </Button>,
    );

    expect(html).toContain('type="button"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled');
    expect(html).toContain('Apagar');
    expect(html).toContain('Carregando');
  });

  it('respeita disabled e type explícitos', () => {
    const html = renderToStaticMarkup(
      <Button type="submit" disabled>
        Enviar
      </Button>,
    );

    expect(html).toContain('type="submit"');
    expect(html).toContain('disabled');
    expect(html).not.toContain('aria-busy');
  });

  it('link usa a mesma linguagem visual', () => {
    const html = renderToStaticMarkup(
      <ButtonLink href="/lab/design" variant="secondary">
        Voltar
      </ButtonLink>,
    );

    expect(html).toContain('href="/lab/design"');
    expect(html).toContain('Voltar');
  });
});

describe('Field e controles', () => {
  it('associa label, dica e erro', () => {
    const html = renderToStaticMarkup(
      <Field id="email" label="E-mail" hint="Nunca aparece" error="Inválido" required>
        <Input
          id="email"
          invalid
          aria-describedby={fieldDescribedBy('email', { hint: true, error: true })}
        />
      </Field>,
    );

    expect(html).toContain('for="email"');
    expect(html).toContain('id="email"');
    expect(html).toContain('id="email-hint"');
    expect(html).toContain('id="email-error"');
    expect(html).toContain('aria-describedby="email-hint email-error"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('role="alert"');
  });

  it('não aponta para descrições que não existem', () => {
    expect(fieldDescribedBy('email', { hint: true })).toBe('email-hint');
    expect(fieldDescribedBy('email', { error: true })).toBe('email-error');
    expect(fieldDescribedBy('email', {})).toBe('');
  });
});

describe('superfícies', () => {
  it('Card, Badge e Alert carregam conteúdo e semântica', () => {
    const html = renderToStaticMarkup(
      <Card tone="accent">
        <Badge tone="success">pronto</Badge>
        <Alert tone="danger" title="Falhou">
          Tente de novo.
        </Alert>
      </Card>,
    );

    expect(html).toContain('pronto');
    expect(html).toContain('role="alert"');
    expect(html).toContain('Falhou');
    expect(html).toContain('Tente de novo.');
  });
});

describe('Dialog', () => {
  it('não renderiza fechado', () => {
    const html = renderToStaticMarkup(
      <Dialog open={false} onClose={() => undefined} title="Publicar">
        corpo
      </Dialog>,
    );
    expect(html).toBe('');
  });

  it('renderiza aberto com rótulos acessíveis', () => {
    const html = renderToStaticMarkup(
      <Dialog
        open
        onClose={() => undefined}
        title="Publicar"
        description="O link fica no ar."
        footer={<Button>Confirmar</Button>}
      >
        corpo
      </Dialog>,
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="dialog-title"');
    expect(html).toContain('aria-describedby="dialog-description"');
    expect(html).toContain('Publicar');
    expect(html).toContain('Confirmar');
  });
});

describe('ThemeScope', () => {
  it('aplica tema, color-scheme e variáveis', () => {
    const html = renderToStaticMarkup(
      <ThemeScope theme="noite">
        <p>texto</p>
      </ThemeScope>,
    );

    expect(html).toContain('data-theme="noite"');
    expect(html).toContain('data-color-scheme="dark"');
    expect(html).toContain('--paper:#17181c');
    expect(html).toContain('color-scheme:dark');
  });
});
