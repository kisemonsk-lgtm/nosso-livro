import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink, ThemeScope } from '@/components/ui';
import styles from './guide.module.css';

export const metadata: Metadata = {
  title: 'Como funciona — Nosso Livro',
  description:
    'Guia do criador: os sete passos para montar, revisar e publicar um livro digital, com link, QR Code, impressão e exclusão.',
  robots: { index: true, follow: true },
};

const STEPS = [
  {
    n: '01',
    title: 'História',
    lead: 'O começo é um título e um tema.',
    body: 'Escolha o nome do livro e uma das seis paletas. O tema vale para capa, spreads, leitura pública e impressão. Você pode mudar depois, mas o livro inteiro acompanha.',
    need: 'Título provisório. O resto pode vir no meio do caminho.',
  },
  {
    n: '02',
    title: 'Pessoas',
    lead: 'Diga quem faz parte.',
    body: 'Cadastre criadores, parceiros e homenageados com nome, papel e relação. Esses nomes aparecem nos créditos, na capa e na página final de impressão.',
    need: 'Pelo menos uma pessoa para liberar a conclusão.',
  },
  {
    n: '03',
    title: 'Fotos',
    lead: 'Escolha as imagens que contam a história.',
    body: 'O envio é direto para o storage. O app valida o tipo e o tamanho, gera variantes AVIF, WebP e JPEG e remove EXIF/GPS. Você acompanha o processamento e pode repetir uma falha.',
    need: 'Pelo menos uma foto pronta (`READY`). Fotos processando também bloqueiam a conclusão.',
  },
  {
    n: '04',
    title: 'Memórias',
    lead: 'As palavras que não cabem na legenda.',
    body: 'Dedicatória, epígrafe, promessa, contrato, “abra quando”, citação, carta, nota de playlist e colofão. A escrita assistida é opcional: parte das suas notas e devolve um rascunho para revisão.',
    need: 'Nada obrigatório. Sem cartas, o livro fica só de imagens.',
  },
  {
    n: '05',
    title: 'Música',
    lead: 'Uma trilha curta, com crédito.',
    body: 'Escolha uma faixa do catálogo curado ou envie um áudio do qual você tem direito. Cada faixa vira um clipe de até 30 segundos; o arquivo inteiro nunca é exposto.',
    need: 'Nada obrigatório. O limite é de 5 faixas por livro.',
  },
  {
    n: '06',
    title: 'Livro',
    lead: 'A composição vira spreads de verdade.',
    body: 'O motor distribui 34 layouts de forma determinística, sem repetir o vizinho, reservando abertura, trilha e retrospectiva. A prévia em memória não basta: você precisa aplicar a composição para salvar.',
    need: 'Composição aplicada (`mode: stored`) para liberar a revisão.',
  },
  {
    n: '07',
    title: 'Revisão',
    lead: 'Confira, conclua e publique.',
    body: 'O wizard mostra bloqueios e avisos. Concluir grava a data de conclusão e a auditoria, mas não publica. Publicar é um segundo gesto, no painel de publicação, e devolve o link e o token uma única vez.',
    need: 'Nenhum bloqueio pendente. A publicação continua sendo sua decisão.',
  },
];

const FAQ = [
  {
    q: 'Perdi o link de edição. Tem recuperação?',
    a: 'Não. O token de edição não é exibido de novo e não existe conta, e-mail ou pergunta secreta. Guarde o link em um gerenciador de senhas ou em um lugar seguro. O link público pode ser rotacionado, mas isso não devolve o token de edição.',
  },
  {
    q: 'Posso editar depois de publicar?',
    a: 'Sim. O link público lê o livro salvo no momento da leitura. Se você recompor e salvar, a próxima visita já vê a versão nova. Para mudar o link, use “Gerar novo link”; o anterior deixa de funcionar.',
  },
  {
    q: 'O QR Code é gerado onde?',
    a: 'No seu navegador, a partir da URL pública. Nenhum serviço externo recebe o link. Se você rotacionar o link, gere o QR novamente.',
  },
  {
    q: 'Como imprimir ou salvar em PDF?',
    a: 'Abra a versão de impressão pelo painel ou por `/a/<token>/imprimir`. O botão abre o diálogo do navegador; escolha “Salvar como PDF”. O arquivo é gerado localmente, com uma página 4:3 por spread.',
  },
  {
    q: 'Alguém denunciou o livro. O que eu faço?',
    a: 'A denúncia aparece no passo de revisão e em `/lab/trust`. Você pode marcar em análise, resolver, arquivar ou resolver e despublicar. A denúncia não guarda IP, nome ou e-mail de quem denunciou.',
  },
  {
    q: 'Como apago de vez?',
    a: 'Primeiro “Despublicar” tira o link do ar. “Excluir” marca o álbum como apagado e inicia a retenção; depois da janela configurada, banco e mídia são purgados. A exclusão definitiva imediata exige digitar o slug do álbum e não tem desfazer.',
  },
];

export default function HowItWorksPage() {
  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.back} href="/">
          ← Nosso Livro
        </Link>
        <p className={styles.eyebrow}>Guia do criador</p>
        <h1 className={styles.title}>
          Sete passos entre a memória e o <em>livro</em>
        </h1>
        <p className={styles.lede}>
          Este guia mostra o que acontece em cada passo, o que bloqueia a conclusão e o que fica
          guardado. Você não precisa preencher tudo de uma vez: o link de edição permite voltar
          quando quiser.
        </p>
        <div className={styles.heroActions}>
          <ButtonLink href="/criar" size="lg">
            Começar um livro
          </ButtonLink>
          <ButtonLink href="/confianca" variant="secondary" size="lg">
            Privacidade e retenção
          </ButtonLink>
        </div>
      </header>

      <main className={styles.content}>
        <section className={styles.section} aria-labelledby="antes">
          <h2 id="antes" className={styles.sectionTitle}>
            Antes de começar
          </h2>
          <div className={styles.prep}>
            <article>
              <h3>Separe as fotos</h3>
              <p>
                Escolha uma seleção, não o rolo inteiro. Imagens muito grandes são redimensionadas;
                o limite é de 15 MB por foto e 400 fotos por livro.
              </p>
            </article>
            <article>
              <h3>Pense nas pessoas</h3>
              <p>
                Nomes e relações aparecem nos créditos. Você pode usar só o primeiro nome ou um
                apelido; o livro é seu.
              </p>
            </article>
            <article>
              <h3>Escreva algumas notas</h3>
              <p>
                Uma frase, um lugar, uma data. As notas alimentam as cartas e, se você quiser, a
                escrita assistida. A IA não recebe suas fotos.
              </p>
            </article>
            <article>
              <h3>Confira os direitos</h3>
              <p>
                Música enviada exige confirmação de direito de uso. Fotos de outras pessoas também
                pedem cuidado: publique apenas o que pode ser compartilhado.
              </p>
            </article>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="passos">
          <h2 id="passos" className={styles.sectionTitle}>
            Os sete passos
          </h2>
          <ol className={styles.steps}>
            {STEPS.map((step) => (
              <li key={step.n} className={styles.step}>
                <div className={styles.stepHead}>
                  <span className={styles.stepNumber}>{step.n}</span>
                  <h3>{step.title}</h3>
                </div>
                <p className={styles.stepLead}>{step.lead}</p>
                <p className={styles.stepBody}>{step.body}</p>
                <p className={styles.stepNeed}>
                  <strong>Para avançar:</strong> {step.need}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.section} aria-labelledby="depois">
          <h2 id="depois" className={styles.sectionTitle}>
            Depois de publicar
          </h2>
          <div className={styles.afterGrid}>
            <article>
              <h3>Link e QR Code</h3>
              <p>
                Publicar devolve uma URL `/a/pub_…` e o token uma única vez. O QR é desenhado no
                navegador. Compartilhe só com quem deve ler: quem tem o link lê.
              </p>
            </article>
            <article>
              <h3>Rotação e despublicação</h3>
              <p>
                “Gerar novo link” invalida o anterior e preserva a data original de publicação.
                “Despublicar” tira o livro do ar sem apagar o conteúdo.
              </p>
            </article>
            <article>
              <h3>Impressão e ZIP</h3>
              <p>
                A impressão usa o mesmo desenho dos spreads e pode virar PDF pelo navegador. O ZIP
                leva manifesto, texto, fotos processadas e clipes.
              </p>
            </article>
            <article>
              <h3>Denúncia e exclusão</h3>
              <p>
                O rodapé do livro tem “Denunciar conteúdo”. O criador vê a fila na revisão. A
                exclusão definitiva pede o slug e apaga banco, fotos, variantes e clipes.
              </p>
            </article>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="privacidade">
          <h2 id="privacidade" className={styles.sectionTitle}>
            O que fica guardado
          </h2>
          <ul className={styles.list}>
            <li>
              <strong>Token de edição:</strong> só o hash argon2id e o índice cego HMAC. Nem o
              servidor consegue mostrar o token de novo.
            </li>
            <li>
              <strong>Link público:</strong> hash e validade. Expira em 365 dias por padrão; a
              rotação invalida o anterior na hora.
            </li>
            <li>
              <strong>Mídia:</strong> originais no bucket privado, variantes sem EXIF e URLs
              assinadas de curta duração.
            </li>
            <li>
              <strong>Denúncia:</strong> motivo, descrição e status. Sem nome, e-mail ou IP de quem
              denunciou.
            </li>
            <li>
              <strong>Auditoria:</strong> criação, edição, publicação, denúncia, retenção e
              exclusão. Sem conteúdo de cartas nem tokens.
            </li>
            <li>
              <strong>Exclusão:</strong> o álbum apagado sai do ar imediatamente e é purgado depois
              da janela de retenção; a auditoria sobrevive sem o conteúdo.
            </li>
          </ul>
          <p className={styles.note}>
            Os detalhes e os prazos configuráveis estão em <Link href="/confianca">/confianca</Link>{' '}
            e no <code>README</code>. A escrita assistida é opcional, usa o provedor configurado no
            ambiente e marca todo texto gerado com apoio de IA.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="problemas">
          <h2 id="problemas" className={styles.sectionTitle}>
            Perguntas frequentes
          </h2>
          <div className={styles.faq}>
            {FAQ.map((item) => (
              <details key={item.q} className={styles.faqItem}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={styles.cta} aria-labelledby="cta">
          <p className={styles.eyebrow}>Pronto para começar?</p>
          <h2 id="cta" className={styles.ctaTitle}>
            O primeiro passo é só um <em>título</em>.
          </h2>
          <ButtonLink href="/criar" size="lg">
            Criar meu livro
          </ButtonLink>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>
          <Link href="/">Nosso Livro</Link> · <Link href="/confianca">Confiança</Link> ·{' '}
          <Link href="/criar">Criar</Link>
        </p>
        <p>
          Guia do criador. Para operação, backup e retenção, consulte{' '}
          <code>docs/operations.md</code> no repositório.
        </p>
      </footer>
    </ThemeScope>
  );
}
