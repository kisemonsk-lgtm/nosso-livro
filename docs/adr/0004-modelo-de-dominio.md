# ADR 0004 — Modelo de domínio derivado das etapas

- **Status:** aceito (provisório até a spec mestre)
- **Data:** 2026-11-29

## Contexto

A spec mestre não foi entregue. O schema precisa cobrir as Etapas 1–13 sem
retrabalho estrutural, e precisa deixar explícito o que **não** é modelado.

## Decisão

Entidades centrais: `Album`, `Person`, `Chapter`, `Spread`, `Letter`, `Asset`,
`AssetVariant`, `Draft`, `ViewEvent`, `Report`, `AuditLog`, `LlmUsage`,
`ExportJob`, `MusicTrack`, `AlbumTrack`.

Regras:

- `Album.slug` é público e estável; `publicTokenHash` e `editTokenHash` são
  segredos separados.
- `Spread.data` é JSON versionado pelo `layoutId`; o schema Zod de cada layout
  valida na escrita e na renderização. O banco não conhece campos do layout.
- `Spread.order` é único por álbum, o que torna reordenação uma transação
  explícita (sem buracos silenciosos).
- `Letter` pode existir solta ou presa a um spread (`spreadId` anulável).
- `ViewEvent` não tem IP, e-mail, user-agent completo nem fingerprint. Só
  classe de dispositivo, host de referência e país.
- `AuditLog` é append-only por convenção de código; a Etapa 13 adiciona
  permissões de banco que negam `UPDATE`/`DELETE`.
- `Asset.albumId` é anulável para permitir upload antes de o álbum existir;
  `onDelete: SetNull` evita apagar mídia compartilhada por engano.
- `Draft.payload` é a fonte de verdade do autosave; IndexedDB é espelho.

## O que não existe de propósito

- Tabela de usuários, sessões, e-mails, senhas.
- Comentários, curtidas, seguidores, feed.
- Pagamentos, planos, assinaturas.
- Upload de fonte ou asset de terceiros.

## Consequências

- O schema é maior que o MVP, mas cada tabela tem dono e etapa.
- Se a spec mestre trouxer novas entidades (ex.: `SurpriseMode`), elas entram
  como tabela ou JSON em `Album.settings`, sem migração destrutiva.
