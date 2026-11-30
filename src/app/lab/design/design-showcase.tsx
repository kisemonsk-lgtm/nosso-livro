'use client';

import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  Dialog,
  Field,
  Input,
  Select,
  Textarea,
  ThemeScope,
  fieldDescribedBy,
} from '@/components/ui';
import { THEME_LIST, contrastRatio, resolveTheme, type ThemeKey } from '@/design/tokens';
import styles from './design.module.css';

const SWATCHES = [
  { token: 'paper', label: 'Papel' },
  { token: 'paperDeep', label: 'Papel fundo' },
  { token: 'ink', label: 'Tinta' },
  { token: 'muted', label: 'Secundário' },
  { token: 'accent', label: 'Acento' },
  { token: 'rule', label: 'Linha' },
] as const;

export function DesignShowcase() {
  const [themeKey, setThemeKey] = useState<ThemeKey>('papel');
  const [dialogOpen, setDialogOpen] = useState(false);
  const theme = resolveTheme(themeKey);

  return (
    <ThemeScope theme={themeKey} className={styles.shell}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Laboratório · Etapa 3</p>
        <h1 className={styles.title}>
          Design <em>system</em>
        </h1>
        <p className={styles.lede}>
          Seis temas, uma escala tipográfica e componentes acessíveis. Tudo abaixo usa os mesmos
          tokens que o álbum publicado vai usar.
        </p>

        <div className={styles.themeBar} role="group" aria-label="Escolher tema">
          {THEME_LIST.map((option) => (
            <button
              key={option.key}
              type="button"
              className={styles.themeButton}
              aria-pressed={option.key === themeKey}
              onClick={() => setThemeKey(option.key)}
            >
              <span
                className={styles.themeDot}
                style={{ background: option.accent }}
                aria-hidden="true"
              />
              {option.name}
            </button>
          ))}
        </div>
        <p className={styles.themeNote}>{theme.description}</p>
      </header>

      <section className={styles.section} aria-labelledby="type-title">
        <div className={styles.sectionHead}>
          <p className={styles.kicker}>01</p>
          <h2 id="type-title">Tipografia</h2>
        </div>
        <div className={styles.typeGrid}>
          <div>
            <p className={styles.typeLabel}>Display · var(--font-display)</p>
            <p className={styles.display}>Uma história começa assim.</p>
          </div>
          <div>
            <p className={styles.typeLabel}>Título · 2rem</p>
            <p className={styles.h2}>Cartas para depois</p>
          </div>
          <div>
            <p className={styles.typeLabel}>Corpo · 1rem / 1.65</p>
            <p className={styles.body}>
              O texto de apoio respira. Parágrafos curtos, entrelinha generosa e uma medida de
              leitura que não cansa. O álbum é feito para ser lido devagar, no celular ou no papel.
            </p>
          </div>
          <div>
            <p className={styles.typeLabel}>Legenda · 0.78rem</p>
            <p className={styles.caption}>
              Praia do Sono, 2019 · foto de Marina · digitalização em 2026
            </p>
          </div>
          <div>
            <p className={styles.typeLabel}>Mono · metadados</p>
            <p className={styles.mono}>album/8f2c · spread 12 · 1.4 MB</p>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="color-title">
        <div className={styles.sectionHead}>
          <p className={styles.kicker}>02</p>
          <h2 id="color-title">Cores e contraste</h2>
        </div>
        <div className={styles.swatches}>
          {SWATCHES.map((swatch) => {
            const value = theme[swatch.token];
            return (
              <div key={swatch.token} className={styles.swatch}>
                <span className={styles.swatchChip} style={{ background: value }} />
                <span className={styles.swatchName}>{swatch.label}</span>
                <code className={styles.swatchValue}>{value}</code>
              </div>
            );
          })}
        </div>
        <div className={styles.contrastGrid}>
          <div>
            <span className={styles.contrastValue}>
              {contrastRatio(theme.ink, theme.paper).toFixed(2)}:1
            </span>
            <span className={styles.contrastLabel}>tinta sobre papel · AA</span>
          </div>
          <div>
            <span className={styles.contrastValue}>
              {contrastRatio(theme.muted, theme.paper).toFixed(2)}:1
            </span>
            <span className={styles.contrastLabel}>secundário sobre papel</span>
          </div>
          <div>
            <span className={styles.contrastValue}>
              {contrastRatio(theme.accentInk, theme.accent).toFixed(2)}:1
            </span>
            <span className={styles.contrastLabel}>tinta do acento</span>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="components-title">
        <div className={styles.sectionHead}>
          <p className={styles.kicker}>03</p>
          <h2 id="components-title">Componentes</h2>
        </div>

        <div className={styles.gallery}>
          <Card tone="default">
            <h3 className={styles.cardTitle}>Botões</h3>
            <p className={styles.cardText}>Ações primárias, secundárias e destrutivas.</p>
            <div className={styles.row}>
              <Button>Salvar álbum</Button>
              <Button variant="secondary">Pré-visualizar</Button>
              <Button variant="ghost">Cancelar</Button>
              <Button variant="danger">Apagar</Button>
            </div>
            <div className={styles.row}>
              <Button size="sm">Pequeno</Button>
              <Button size="md">Médio</Button>
              <Button size="lg">Grande</Button>
              <Button loading>Enviando…</Button>
              <Button disabled>Indisponível</Button>
            </div>
            <div className={styles.row}>
              <ButtonLink href="/lab/design" variant="secondary">
                Link com cara de botão
              </ButtonLink>
            </div>
          </Card>

          <Card tone="default">
            <h3 className={styles.cardTitle}>Formulário</h3>
            <div className={styles.form}>
              <Field
                id="design-title"
                label="Título do álbum"
                hint="Aparece na capa e no link público."
                required
              >
                <Input
                  id="design-title"
                  placeholder="Nosso começo"
                  defaultValue="Nosso começo"
                  aria-describedby={fieldDescribedBy('design-title', { hint: true })}
                />
              </Field>
              <Field
                id="design-email"
                label="E-mail de contato"
                error="Este e-mail não parece válido."
                hint="Nunca aparece no álbum publicado."
              >
                <Input
                  id="design-email"
                  type="email"
                  defaultValue="marina@"
                  invalid
                  aria-describedby={fieldDescribedBy('design-email', {
                    hint: true,
                    error: true,
                  })}
                />
              </Field>
              <Field id="design-theme" label="Tema">
                <Select id="design-theme" defaultValue={themeKey}>
                  {THEME_LIST.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="design-note" label="Dedicatória" hint="Até 280 caracteres.">
                <Textarea
                  id="design-note"
                  rows={3}
                  defaultValue="Para quem ficou."
                  aria-describedby={fieldDescribedBy('design-note', { hint: true })}
                />
              </Field>
            </div>
          </Card>

          <Card tone="default">
            <h3 className={styles.cardTitle}>Estados</h3>
            <div className={styles.row}>
              <Badge tone="neutral">rascunho</Badge>
              <Badge tone="accent">em edição</Badge>
              <Badge tone="success">pronto</Badge>
              <Badge tone="warning">processando</Badge>
              <Badge tone="danger">falhou</Badge>
            </div>
            <div className={styles.stack}>
              <Alert tone="info" title="Salvo automaticamente">
                A última alteração foi salva há 12 segundos.
              </Alert>
              <Alert tone="success" title="Álbum publicado">
                O link público está no ar e pode ser compartilhado.
              </Alert>
              <Alert tone="warning" title="Processando mídia">
                Uma foto ainda está sendo convertida. Você pode continuar editando.
              </Alert>
              <Alert tone="danger" title="Falha no upload">
                O arquivo enviado não é uma imagem válida.
              </Alert>
            </div>
          </Card>

          <Card tone="accent">
            <h3 className={styles.cardTitle}>Diálogo acessível</h3>
            <p className={styles.cardText}>
              Foco preso no painel, Escape fecha, foco volta ao gatilho. O overlay não deixa a
              página de trás interativa.
            </p>
            <Button variant="secondary" onClick={() => setDialogOpen(true)}>
              Abrir diálogo
            </Button>
            <Dialog
              open={dialogOpen}
              onClose={() => setDialogOpen(false)}
              title="Publicar este álbum?"
              description="O link público passa a funcionar imediatamente. Você pode despublicar depois."
              footer={
                <>
                  <Button variant="ghost" onClick={() => setDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button onClick={() => setDialogOpen(false)}>Publicar</Button>
                </>
              }
            >
              <p>
                Serão publicados <strong>12 spreads</strong>, <strong>38 fotos</strong> e{' '}
                <strong>4 cartas</strong>. Nomes de pessoas aparecem como você os escreveu.
              </p>
            </Dialog>
          </Card>
        </div>
      </section>

      <footer className={styles.footer}>
        <p>
          Tokens em <code>src/design/tokens.ts</code>. Componentes em <code>src/components/ui</code>
          . Contraste conferido por teste em todos os temas.
        </p>
      </footer>
    </ThemeScope>
  );
}
