# Guia do criador — Nosso Livro

Este guia é para quem vai criar um livro. Ele não supõe conhecimento técnico e
não substitui a página `/como-funciona`, que é a versão navegável.

## 1. Antes de abrir o wizard

Separe:

- **um título provisório** — pode mudar depois;
- **as pessoas** que fazem parte da história (nome e relação);
- **uma seleção de fotos** — não o rolo inteiro; até 400 imagens e 15 MB cada;
- **algumas notas** — uma frase, um lugar, uma data;
- **a trilha**, se houver, com direito de uso confirmado. O limite é de 5 faixas e
  cada uma vira um clipe de 30 segundos.

Não é preciso criar conta. O livro nasce com um **token de edição** e um link no
formato:

```text
https://seu-dominio/criar#editar=<albumId>.<editToken>
```

O trecho depois de `#` não é enviado ao servidor; o wizard o guarda no
`sessionStorage` e limpa a barra de endereço. **Guarde esse link** em um
gerenciador de senhas. Sem ele não há recuperação: não existe e-mail, senha ou
pergunta secreta.

## 2. Os sete passos

| Passo    | O que fazer                                               | O que bloqueia                |
| -------- | --------------------------------------------------------- | ----------------------------- |
| História | título, tema e tom do livro                               | título vazio                  |
| Pessoas  | criadores, parceiros e homenageados                       | nenhuma pessoa                |
| Fotos    | enviar, aguardar o processamento e escolher as imagens    | nenhuma foto `READY`          |
| Memórias | dedicatória, carta, promessa, “abra quando”, citação etc. | nada (etapa opcional)         |
| Música   | escolher do catálogo ou enviar um áudio com direito       | nada (etapa opcional)         |
| Livro    | compor e **aplicar** a composição                         | prévia em memória, sem salvar |
| Revisão  | conferir bloqueios, concluir e publicar                   | qualquer bloqueio anterior    |

Avisos não bloqueiam: foto com falha, álbum já publicado, mais de 5 faixas, tema
desconhecido. Corrija o que fizer sentido e siga.

### Fotos

O upload vai direto para o storage; a API só assina a URL e valida o arquivo. O
processamento gera variantes AVIF, WebP e JPEG, remove EXIF/GPS e calcula
blurhash/pHash. Se uma foto falhar, use **Repetir** no passo de fotos.

### Memórias e IA

A escrita assistida é opcional. Você escreve as notas, escolhe tom e tamanho, e
recebe um rascunho. O texto **não é salvo automaticamente**: revise, edite e
aceite. Todo texto aceito com apoio de IA recebe a marca
“Texto escrito com assistência de IA” na leitura, na impressão e no ZIP.

Por padrão, o provedor é `mock`, local. Se o ambiente usar OpenAI, Anthropic ou
Ollama, apenas as notas necessárias são enviadas; fotos e a lista de pessoas não
vão para o provedor.

### Livro

A composição distribui 34 layouts com seed determinística e sem repetir o
vizinho. A abertura e a trilha reservam fotos primeiro; a retrospectiva entra
antes do fechamento quando solicitada. **Aplique a composição** para gravar os
spreads. A prévia em memória não libera a revisão.

## 3. Publicar

No passo de revisão, o painel de publicação mostra o status e permite:

- **Publicar** — devolve o link `/a/pub_…` e o token uma única vez;
- **Gerar novo link** — invalida o anterior na hora e preserva a data original;
- **Despublicar** — o link deixa de funcionar, mas o conteúdo continua salvo;
- **Copiar/abrir** — a URL e a página pública.

O **QR Code** é desenhado no navegador, sem serviço externo. Se o link for
rotacionado, gere o QR novamente.

O link público expira em **365 dias** por padrão (`PUBLIC_TOKEN_TTL_DAYS`). Quem
tem o link lê; não há login de leitor. Tokens inválidos, expirados,
despublicados ou de álbum apagado devolvem o mesmo 404.

## 4. Imprimir, PDF e ZIP

- **Impressão/PDF:** abra `/a/<token>/imprimir` ou o link do painel. O botão
  “Imprimir / Salvar como PDF” usa o diálogo do navegador; uma página 4:3 por
  spread, com capa e créditos. O PDF é gerado localmente.
- **ZIP:** o painel de exportação baixa `manifest.json`, `livro.txt`,
  `LEIA-ME.txt`, `fotos/` (variantes sem EXIF) e `musica/` (clipes de 30 s). O
  arquivo é montado em memória e recusa passar de 200 MB.

## 5. Denúncia, privacidade e exclusão

- O rodapé do livro tem **“Denunciar conteúdo”**. A denúncia é anônima, aceita
  até 2.000 caracteres e aparece no seu painel de revisão. Você pode marcar em
  análise, resolver, arquivar ou **resolver e despublicar**.
- **Despublicar** tira o link do ar imediatamente.
- **Excluir** marca o álbum como `DELETED`, limpa o link e agenda a purga. Depois
  da janela de retenção (30 dias por padrão), banco e mídia são apagados.
- A **exclusão definitiva** pelo painel/laboratório pede o slug do álbum e apaga
  na hora, sem desfazer. A auditoria sobrevive sem o conteúdo.
- A página `/confianca` explica os prazos e os limites atuais.

## 6. Problemas comuns

| Sintoma                                | Causa provável                                   | O que fazer                                                                        |
| -------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------- |
| “Livro não encontrado” no link público | link rotacionado, expirado ou álbum despublicado | use o link atual no painel ou publique de novo                                     |
| Fotos não aparecem na leitura          | URLs assinadas de 15 min venceram                | recarregue a página; a leitura assina de novo                                      |
| Foto fica em processamento             | worker ocupado ou arquivo inválido               | aguarde, confira o estado e use **Repetir**                                        |
| Não consigo concluir                   | bloqueio no passo indicado                       | o wizard mostra o link para o passo pendente                                       |
| Escrita assistida falha                | cota diária, provedor sem chave ou timeout       | revise as notas, tente mais tarde ou use `mock` no ambiente                        |
| Perdi o link de edição                 | token não é recuperável                          | se o álbum já foi publicado, ainda é possível ler; para editar, não há recuperação |
| Quero apagar tudo agora                | exclusão normal tem janela de retenção           | use a exclusão definitiva com confirmação do slug                                  |

## 7. O que ainda não existe

- conta, login, recuperação por e-mail ou múltiplos editores;
- moderação humana externa com SLA (a fila é do criador);
- edição colaborativa em tempo real;
- PDF gerado no servidor (o PDF é a impressão do navegador);
- aplicativo nativo.

Para operação, backup e retenção, consulte `docs/operations.md` e
`docs/deploy.md`.
