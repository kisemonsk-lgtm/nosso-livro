# ADR 0002 — Identidade por tokens opacos, sem contas

- **Status:** aceito
- **Data:** 2026-11-29

## Contexto

O álbum é um presente. Pedir cadastro antes de escrever a primeira carta mata a
conversão e coleta dados pessoais sem necessidade. Ao mesmo tempo, o criador
precisa voltar, editar, publicar e apagar o que é seu.

## Decisão

Cada álbum nasce com dois segredos de 32 bytes:

- `editToken` — devolve acesso total de edição. Fica no link do painel e/ou em
  cookie `httpOnly`. Persistimos apenas o hash argon2id.
- `publicToken` — resolve o link público. Também persistido como hash.

Argon2id não é pesquisável. Para achar o álbum sem varrer a tabela, cada token
tem também um **blind index**: `HMAC-SHA256(token, APP_SECRET)` em coluna única
(`editTokenLookup` / `publicTokenLookup`). A busca acontece pelo HMAC; a
autorização final continua sendo o argon2id. Sem `APP_SECRET`, um dump do banco
não permite testar tokens offline.

O rascunho usa um `DraftToken` separado, em cookie `httpOnly`, `Secure` em
produção e `SameSite=Lax`, com hash HMAC no banco (`Draft.cookieHash`). Na
publicação, o token de rascunho rotaciona.

Não existe login, e-mail, senha, recuperação de conta nem perfil público. Perder
o link de edição significa perder a edição — isso é explícito na UI.

## Consequências

- Zero PII obrigatória. O banco não guarda e-mail.
- Tokens só aparecem uma vez; a UI precisa oferecer cópia e QR do link de
  edição.
- Ataques de enumeração são tratados com 404 idêntico e tempo constante.
- O blind index acelera a busca sem transformar o hash em credencial
  pesquisável; vazar o banco não basta para entrar.
- Um token vazado é revogável apenas rotacionando o hash — implementado na
  Etapa 1.
