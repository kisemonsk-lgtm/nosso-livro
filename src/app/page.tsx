import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink, ThemeScope } from '@/components/ui';
import { THEMES } from '@/design/tokens';
import styles from './landing.module.css';

export const metadata: Metadata = {
  title: 'Nosso Livro — histórias que viram livro',
  description:
    'Reúna fotos, pessoas, cartas e música em um livro digital que se abre por link ou QR Code. Sete passos, nenhuma conta, nenhum feed.',
  robots: { index: true, follow: true },
  openGraph: {
    title: 'Nosso Livro — histórias que viram livro',
    description:
      'Fotos, cartas, música e memória em um livro digital que se abre por link ou QR Code.',
    type: 'website',
    locale: 'pt_BR',
  },
};

const STEPS = [
  {
    n: '01',
    title: 'História',
    text: 'Dê um título, escolha o tema e conte em poucas linhas o que esse livro celebra.',
  },
  {
    n: '02',
    title: 'Pessoas',
    text: 'Quem faz parte? Nomes, papéis e relações entram nos créditos e nas páginas.',
  },
  {
    n: '03',
    title: 'Fotos',
    text: 'Envie as imagens; o livro gera variantes leves, sem EXIF e sem abrir o original.',
  },
  {
    n: '04',
    title: 'Memórias',
    text: 'Dedicatórias, cartas, promessas e “abra quando” ganham página própria.',
  },
  {
    n: '05',
    title: 'Música',
    text: 'Escolha uma trilha do catálogo ou envie um áudio com direito confirmado.',
  },
  {
    n: '06',
    title: 'Livro',
    text: 'A composição distribui 34 layouts sem repetir o vizinho; você aplica e ajusta.',
  },
  {
    n: '07',
    title: 'Revisão',
    text: 'Confira tudo, conclua e publique. O link e o QR só existem quando você decide.',
  },
];

const FEATURES = [
  {
    kicker: 'Pessoas',
    title: 'Quem estava lá',
    text: 'Créditos de criadores, parceiros e homenageados aparecem no livro e na impressão.',
  },
  {
    kicker: 'Fotos',
    title: 'Imagens com cuidado',
    text: 'Variantes AVIF, WebP e JPEG, URLs assinadas e remoção de GPS/EXIF no upload.',
  },
  {
    kicker: 'Cartas',
    title: 'Palavras que ficam',
    text: 'Dedicatória, epígrafe, promessa, contrato, carta e colofão — com revisão humana.',
  },
  {
    kicker: 'Música',
    title: 'Uma trilha, não um player',
    text: 'Clipes de até 30 segundos com título, artista e licença em cada página de música.',
  },
];

const FAQ = [
  {
    q: 'Preciso criar conta?',
    a: 'Não. O álbum nasce com um token de edição e o leitor recebe um link público opaco. Não há e-mail, senha, perfil ou feed.',
  },
  {
    q: 'O link fica público para sempre?',
    a: 'Não. O link expira em 365 dias por padrão e pode ser rotacionado ou despublicado a qualquer momento. O QR Code aponta para o link atual.',
  },
  {
    q: 'A IA escreve o livro por mim?',
    a: 'Não. A escrita assistida é opcional, parte das suas notas e devolve um rascunho para revisão. Todo texto com apoio de IA recebe um aviso no livro.',
  },
  {
    q: 'Consigo imprimir ou baixar?',
    a: 'Sim. A versão de impressão usa o mesmo desenho dos spreads e o diálogo “Salvar como PDF” do navegador. Há também um ZIP com manifesto, texto, fotos e clipes.',
  },
  {
    q: 'E se eu me arrepender?',
    a: 'Despublicar tira o livro do ar na hora. Excluir marca o álbum para purga e, depois da janela de retenção, apaga banco e mídia. Você também pode pedir a exclusão definitiva na hora.',
  },
];

export default function HomePage() {
  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.nav}>
        <Link className={styles.brand} href="/">
          <span className={styles.brandMark} aria-hidden="true">
            N
          </span>
          Nosso Livro
        </Link>
        <nav className={styles.navLinks} aria-label="Principal">
          <Link href="/como-funciona">Como funciona</Link>
          <Link href="/confianca">Privacidade</Link>
          <Link className={styles.navCta} href="/criar">
            Criar um livro
          </Link>
        </nav>
      </header>

      <main>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>Álbum digital · sem cadastro</p>
            <h1 id="hero-title" className={styles.title}>
              A memória merece um livro, não um <em>feed</em>.
            </h1>
            <p className={styles.lede}>
              Reúna fotos, pessoas, cartas e uma trilha em um livro digital que se abre por link ou
              QR Code. Sete passos, nenhuma conta, nenhum feed.
            </p>
            <div className={styles.heroActions}>
              <ButtonLink href="/criar" size="lg">
                Criar meu livro
              </ButtonLink>
              <ButtonLink href="/como-funciona" variant="secondary" size="lg">
                Ver como funciona
              </ButtonLink>
            </div>
            <p className={styles.finePrint}>
              Nada é publicado sem a sua confirmação. O link de edição é a única chave — guarde-o
              como guardaria o livro.
            </p>
          </div>

          <div className={styles.heroVisual} aria-hidden="true">
            <div className={styles.pageBack} />
            <div className={styles.pageMid} />
            <div className={styles.pageFront}>
              <p className={styles.pageKicker}>Para a Ana</p>
              <p className={styles.pageQuote}>
                “A gente se conheceu na varanda. Você fez um bolo de laranja e ficou.”
              </p>
              <div className={styles.pagePhoto}>
                <span className={styles.pagePhotoGlow} />
                <span className={styles.pagePhotoCaption}>verão de 2019 · a varanda</span>
              </div>
              <div className={styles.pageFoot}>
                <span>Nosso primeiro verão</span>
                <span>p. 04</span>
              </div>
            </div>
            <div className={styles.pageTag}>
              <span className={styles.pageTagDot} />
              composto com 34 layouts
            </div>
          </div>
        </section>

        <section className={styles.stats} aria-label="Em números">
          <div>
            <strong>34</strong>
            <span>layouts editoriais</span>
          </div>
          <div>
            <strong>6</strong>
            <span>temas de papel</span>
          </div>
          <div>
            <strong>7</strong>
            <span>passos guiados</span>
          </div>
          <div>
            <strong>0</strong>
            <span>cadastros e feeds</span>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="entra-title">
          <div className={styles.sectionHead}>
            <p className={styles.eyebrow}>O que entra</p>
            <h2 id="entra-title" className={styles.sectionTitle}>
              Um livro feito das coisas que <em>importam</em>
            </h2>
            <p className={styles.sectionLede}>
              Não é uma galeria infinita. É uma seleção: as pessoas, as imagens e as palavras que
              contam uma história com começo, meio e fim.
            </p>
          </div>
          <div className={styles.cardGrid}>
            {FEATURES.map((feature) => (
              <article key={feature.kicker} className={styles.featureCard}>
                <p className={styles.featureKicker}>{feature.kicker}</p>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="passos-title">
          <div className={styles.sectionHead}>
            <p className={styles.eyebrow}>Sete passos</p>
            <h2 id="passos-title" className={styles.sectionTitle}>
              Do rascunho ao link, <em>sem pressa</em>
            </h2>
            <p className={styles.sectionLede}>
              Cada passo mostra o que falta e o que é opcional. Você pode parar, fechar o navegador
              e voltar pelo link de edição.
            </p>
          </div>
          <ol className={styles.steps}>
            {STEPS.map((step) => (
              <li key={step.n} className={styles.step}>
                <span className={styles.stepNumber}>{step.n}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section
          className={`${styles.section} ${styles.themesSection}`}
          aria-labelledby="temas-title"
        >
          <div className={styles.sectionHead}>
            <p className={styles.eyebrow}>Temas</p>
            <h2 id="temas-title" className={styles.sectionTitle}>
              Papel, não template
            </h2>
            <p className={styles.sectionLede}>
              Seis paletas com contraste testado. O tema vale para o livro inteiro — capa, spreads,
              impressão e leitura pública.
            </p>
          </div>
          <ul className={styles.themes}>
            {Object.values(THEMES).map((theme) => (
              <li key={theme.key} className={styles.theme}>
                <span
                  className={styles.themeSwatch}
                  style={{ background: theme.paper, borderColor: theme.rule }}
                  aria-hidden="true"
                >
                  <span style={{ background: theme.ink }} />
                  <span style={{ background: theme.accent }} />
                </span>
                <strong>{theme.name}</strong>
                <span>{theme.description}</span>
              </li>
            ))}
          </ul>
        </section>

        <section
          className={`${styles.section} ${styles.trustSection}`}
          aria-labelledby="confianca-title"
        >
          <div className={styles.trustCopy}>
            <p className={styles.eyebrow}>Confiança</p>
            <h2 id="confianca-title" className={styles.sectionTitle}>
              Privacidade não é um <em>modo</em>
            </h2>
            <p className={styles.sectionLede}>
              O livro não é um perfil público. O acesso é um token opaco, a mídia é assinada e o
              leitor não é rastreado por nome, e-mail ou fingerprint.
            </p>
            <ButtonLink href="/confianca" variant="secondary">
              Ler a política de confiança
            </ButtonLink>
          </div>
          <ul className={styles.trustList}>
            <li>
              <strong>Sem conta.</strong> Token de edição e link público, nada de senha ou perfil.
            </li>
            <li>
              <strong>Sem EXIF.</strong> As fotos perdem GPS e metadados nas variantes servidas.
            </li>
            <li>
              <strong>IA com aviso.</strong> Texto assistido é revisado e marcado no livro.
            </li>
            <li>
              <strong>Denúncia e retenção.</strong> Quem recebeu o link pode apontar um problema;
              exclusão tem prazo e auditoria.
            </li>
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="faq-title">
          <div className={styles.sectionHead}>
            <p className={styles.eyebrow}>Perguntas</p>
            <h2 id="faq-title" className={styles.sectionTitle}>
              Antes de começar
            </h2>
          </div>
          <div className={styles.faq}>
            {FAQ.map((item) => (
              <details key={item.q} className={styles.faqItem}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={styles.finalCta} aria-labelledby="cta-title">
          <p className={styles.eyebrow}>Comece pelo título</p>
          <h2 id="cta-title" className={styles.ctaTitle}>
            Que história vira o seu <em>livro</em>?
          </h2>
          <p className={styles.ctaText}>
            Leva menos de um minuto para abrir o primeiro rascunho. O resto pode esperar o tempo que
            a memória pedir.
          </p>
          <div className={styles.heroActions}>
            <ButtonLink href="/criar" size="lg">
              Criar meu livro
            </ButtonLink>
            <ButtonLink href="/como-funciona" variant="secondary" size="lg">
              Ver o guia
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerBrand}>
          <span className={styles.brandMark} aria-hidden="true">
            N
          </span>
          <p>
            Nosso Livro é um projeto de álbum digital: fotos, cartas, música e memória em um livro
            que se abre por link.
          </p>
        </div>
        <nav className={styles.footerLinks} aria-label="Rodapé">
          <Link href="/criar">Criar</Link>
          <Link href="/como-funciona">Guia</Link>
          <Link href="/confianca">Confiança</Link>
          <Link href="/lab/trust">Laboratório</Link>
          <a href="/api/openapi.json">API</a>
        </nav>
        <p className={styles.copyright}>
          Feito com Next.js, Postgres, Redis e S3. Sem anúncios, sem rastreadores de terceiros.
        </p>
      </footer>
    </ThemeScope>
  );
}
