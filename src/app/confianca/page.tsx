import type { Metadata } from 'next';
import Link from 'next/link';
import { ThemeScope } from '@/components/ui';
import styles from './trust.module.css';

export const metadata: Metadata = {
  title: 'Confiança e privacidade — Nosso Livro',
  description:
    'Como o Nosso Livro trata privacidade, conteúdo público, inteligência artificial, denúncias e exclusão definitiva.',
  robots: { index: true, follow: true },
};

export default function TrustPage() {
  return (
    <ThemeScope theme="papel" className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.back} href="/">
          ← Nosso Livro
        </Link>
        <p className={styles.eyebrow}>Confiança</p>
        <h1 className={styles.title}>
          Um livro íntimo pede <em>cuidado explícito</em>
        </h1>
        <p className={styles.lede}>
          O Nosso Livro não tem cadastro, feed ou perfil público. O acesso é um link opaco, e o
          conteúdo só existe para quem recebeu esse link. Abaixo está o que fazemos — e o que ainda
          não está resolvido.
        </p>
      </header>

      <main className={styles.content}>
        <section className={styles.section} aria-labelledby="privacidade">
          <h2 id="privacidade" className={styles.sectionTitle}>
            Privacidade por padrão
          </h2>
          <ul className={styles.list}>
            <li>
              <strong>Sem conta.</strong> O criador recebe um token de edição uma única vez; o
              leitor recebe um link público opaco. Não pedimos nome, e-mail ou senha.
            </li>
            <li>
              <strong>Tokens só em hash.</strong> O banco guarda argon2id + índice cego HMAC. Um
              vazamento do banco não permite testar links offline.
            </li>
            <li>
              <strong>Leitura sem rastreio pessoal.</strong> Métricas, quando existirem, são
              agregadas e não guardam IP, user-agent completo ou fingerprint.
            </li>
            <li>
              <strong>Mídia assinada.</strong> Fotos e áudios usam URLs temporárias; o storage
              privado não é aberto por bucket público.
            </li>
            <li>
              <strong>Sem EXIF no arquivo.</strong> As variantes exportadas removem metadados de
              localização; os originais ficam no storage privado.
            </li>
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="ia">
          <h2 id="ia" className={styles.sectionTitle}>
            Inteligência artificial com aviso
          </h2>
          <p>
            A escrita assistida é opcional e sempre revisada pelo criador. Todo texto gerado com
            apoio de IA recebe a marca <strong>“Texto escrito com assistência de IA”</strong> na
            leitura, na impressão e no arquivo exportado. O aviso geral aparece no fim do livro.
          </p>
          <p>
            Por padrão, o provedor é <code>mock</code> e roda localmente. Quando um provedor externo
            é configurado, apenas o contexto necessário da carta é enviado; o Nosso Livro não usa
            seu conteúdo para treinar modelos. A cota diária limita custo e abuso.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="denuncias">
          <h2 id="denuncias" className={styles.sectionTitle}>
            Denúncia e moderação
          </h2>
          <p>
            Quem recebeu um link pode usar <strong>“Denunciar conteúdo”</strong> no rodapé do livro.
            A denúncia não pede identificação e não guarda IP. Ela aparece no painel de revisão do
            criador, que pode marcar em análise, arquivar ou resolver e despublicar o livro na hora.
          </p>
          <p>
            Nesta versão não há uma equipe externa de moderação nem canal de emergência. Denúncias
            de risco imediato devem também procurar as autoridades competentes. A fila de moderação
            externa é uma evolução planejada, não um recurso existente.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="retencao">
          <h2 id="retencao" className={styles.sectionTitle}>
            Retenção e exclusão definitiva
          </h2>
          <ul className={styles.list}>
            <li>
              <strong>Rascunhos</strong> expiram e são removidos após uma janela de segurança.
            </li>
            <li>
              <strong>Álbuns apagados</strong> ficam marcados como <code>DELETED</code> e são
              purgados, com banco e mídia, depois de 30 dias por padrão.
            </li>
            <li>
              <strong>Mídia órfã</strong> — uploads pendentes, falhos ou sem álbum — é limpa após 24
              horas.
            </li>
            <li>
              <strong>Denúncias encerradas</strong> são removidas após 180 dias; as abertas
              permanecem para revisão.
            </li>
            <li>
              <strong>Exclusão imediata</strong> pode ser pedida pelo criador no painel de revisão,
              digitando o slug do álbum como confirmação. A ação apaga banco, fotos, variantes e
              clipes.
            </li>
          </ul>
          <p className={styles.note}>
            A auditoria de exclusão sobrevive sem o conteúdo do álbum: guarda apenas slug, data e
            contagem de objetos apagados.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="seguranca">
          <h2 id="seguranca" className={styles.sectionTitle}>
            Segurança técnica
          </h2>
          <ul className={styles.list}>
            <li>
              CSP, HSTS em produção, <code>nosniff</code>, bloqueio de frames e Referrer-Policy
              restrita.
            </li>
            <li>
              Páginas públicas com <code>noindex</code>, <code>no-referrer</code> e{' '}
              <code>Cache-Control: no-store</code>.
            </li>
            <li>Rate limit por rota, com queda para memória se o Redis oscilar.</li>
            <li>Limite de corpo, validação Zod e respostas 404 uniformes para tokens inválidos.</li>
            <li>Auditoria de publicação, despublicação, denúncia, retenção e exclusão.</li>
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="limites">
          <h2 id="limites" className={styles.sectionTitle}>
            Limites conhecidos
          </h2>
          <p>
            O projeto está em evolução. Ainda não há moderação humana externa, recuperação de conta
            por e-mail, backup verificado em produção nem SLA. A implantação real com Postgres,
            Redis e S3/MinIO precisa ser validada em uma máquina com Docker e credenciais. O
            relatório da etapa de confiança registra o que foi testado e o que segue pendente.
          </p>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>
          Dúvidas sobre privacidade ou conteúdo? O criador do livro vê as denúncias no painel de
          revisão. Para detalhes técnicos, consulte o README e os relatórios do projeto.
        </p>
        <p>
          <Link href="/">Voltar ao início</Link> · <Link href="/criar">Criar um livro</Link>
        </p>
      </footer>
    </ThemeScope>
  );
}
