# Operação — confiança, retenção e backup

Este runbook cobre a Etapa 13. Ele foi escrito para uma instalação com Postgres,
Redis e S3/MinIO reais. Nesta máquina esses serviços não existem, então os
comandos abaixo **não foram executados**; a lógica de negócio está testada, mas
a integração real continua pendente.

## 1. Variáveis obrigatórias

```text
APP_SECRET                 segredo dos tokens e hashes
MAINTENANCE_SECRET         ≥ 32 chars; protege /api/v1/maintenance/*
RETENTION_ALBUM_DAYS       padrão 30
RETENTION_ASSET_HOURS      padrão 24
RETENTION_DRAFT_DAYS       padrão 30
RETENTION_REPORT_DAYS      padrão 180
```

Sem `MAINTENANCE_SECRET`, as rotas de manutenção respondem `503
maintenance_disabled`. Com o segredo errado, respondem o mesmo `404` de token
inválido.

## 2. Rotina de retenção

O dry-run só lê:

```bash
curl -sS http://localhost:3000/api/v1/maintenance/retention \
  -H "x-maintenance-key: $MAINTENANCE_SECRET"
```

A execução apaga álbuns `DELETED` mais antigos que a janela, assets
`PENDING`/`PROCESSING`/`FAILED` antigos, assets sem álbum, rascunhos vencidos e
denúncias encerradas antigas:

```bash
curl -sS -X POST http://localhost:3000/api/v1/maintenance/retention \
  -H "x-maintenance-key: $MAINTENANCE_SECRET" \
  -H 'content-type: application/json' \
  -d '{"dryRun":false}'
```

Agende uma vez por dia, em horário de baixa, com timeout e alerta em caso de
`warnings` ou resposta não-200. Exemplo de cron:

```cron
15 3 * * * curl -fsS -X POST https://livro.example/api/v1/maintenance/retention \
  -H "x-maintenance-key: $MAINTENANCE_SECRET" \
  -H 'content-type: application/json' -d '{"dryRun":false}' \
  >> /var/log/nosso-livro-retention.log 2>&1
```

A rotina é idempotente: se o processo cair no meio, a próxima execução termina
o trabalho. Falhas de storage viram `warnings` e não impedem a limpeza do banco;
verifique o log e o endpoint de observabilidade.

## 3. Observabilidade

| Sinal                 | Como ler                                  | Alerta sugerido                                                |
| --------------------- | ----------------------------------------- | -------------------------------------------------------------- |
| Liveness              | `GET /health`                             | 200 ausente por 2 min                                          |
| Dependências          | `GET /ready`                              | 503 por 2 min                                                  |
| Contagens e auditoria | `GET /api/v1/maintenance/observability`   | erro 5xx, `reports.byStatus.OPEN` > 20, `retention` inesperado |
| Auditoria do álbum    | `GET /api/v1/albums/:id/audit` com Bearer | evento de purge sem confirmação                                |
| Retenção              | log diário e `warnings`                   | qualquer `warnings` > 0                                        |

O retrato é JSON, sem Prometheus/OpenTelemetry obrigatório; `SENTRY_DSN` e
`OTEL_EXPORTER_OTLP_ENDPOINT` continuam disponíveis para o transporte da
plataforma de deploy. Não registre tokens, `publicTokenHash` nem conteúdo de
cartas em logs.

## 4. Backup

O backup precisa de duas partes: banco e objetos do storage. Sem as duas, o
banco aponta para chaves que não existem.

### Banco

```bash
pg_dump --format=custom --no-owner --no-privileges \
  --file=backups/$(date +%Y%m%d-%H%M%S)/postgres.dump "$DATABASE_URL"
```

### Storage

Com MinIO Client:

```bash
mc mirror --overwrite local/livro backups/$(date +%Y%m%d-%H%M%S)/storage
```

Com AWS CLI e endpoint S3-compatible:

```bash
aws --endpoint-url "$S3_ENDPOINT" s3 sync "s3://$S3_BUCKET" \
  backups/$(date +%Y%m%d-%H%M%S)/storage
```

Os scripts `scripts/backup.sh` e `scripts/backup.ps1` automatizam as duas
partes e falham de forma explícita se `pg_dump` não existir. Eles não fazem
upload remoto nem criptografia; o destino deve ser um bucket/volume com
criptografia em repouso e retenção definida.

### Restauração

1. Restaure o banco em uma instância vazia:
   `pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" postgres.dump`.
2. Restaure o storage no bucket configurado.
3. Rode `GET /ready` e `GET /health`.
4. Abra um álbum de teste e confira foto, áudio, leitura pública e impressão.
5. Faça um dry-run de retenção para confirmar que as datas estão coerentes.

Faça um ensaio de restauração antes de considerar o backup válido. Um dump
nunca testado não é um backup.

## 5. Incidentes de conteúdo

1. **Denúncia recebida.** O criador vê a fila em `/criar` (revisão) ou em
   `/lab/trust`. O registro não contém IP, e-mail ou nome de quem denunciou.
2. **Risco imediato.** O criador escolhe “Resolver e despublicar”; o link e o QR
   deixam de funcionar imediatamente. Se necessário, também gera um novo link
   em “Publicação”.
3. **Exclusão definitiva.** No laboratório ou na API, `POST
/api/v1/albums/:id/purge` com `{ "confirmSlug": "<slug>" }` apaga banco,
   originais, variantes e clipes. A auditoria mantém slug, data e contagem.
4. **Vazamento de link.** Rotacione o link público; o anterior é invalidado. O
   token de edição não é exibido de novo pelo servidor — se ele vazar, o álbum
   deve ser tratado como comprometido e recriado/purgado.
5. **Falha de storage.** A exportação e a leitura mostram mídia ausente sem
   derrubar o restante; a retenção registra `storage_delete_failed`. Reprocesse
   ou reenvie a mídia e investigue o bucket.

## 6. Segurança aplicada

- CSP com `frame-ancestors 'none'`, `object-src 'none'` e `form-action 'self'`;
  mídia liberada do próprio site e do endpoint S3.
- HSTS em produção; `nosniff`, `X-Frame-Options: DENY`, Permissions-Policy e
  Referrer-Policy restritiva.
- Páginas `/a/*` com `no-referrer`, `noindex` e `Cache-Control: no-store`.
- Rate limit por rota; o relatório de denúncia usa 5/hora por IP.
- Corpo JSON limitado a 256 KB; schemas Zod estritos; erros de token uniformes.
- ZIP de exportação contém apenas variantes processadas, sem EXIF/GPS.

## 7. Pendências conhecidas

- Sem moderação humana externa; a fila é do criador.
- Sem CI verde nem `docker compose up` verificados nesta máquina.
- Backup/restauração reais, storage real e impressão em papel não testados.
- Sem política de retenção de logs de aplicação; o runbook assume o provedor.
- Sem nonce na CSP; `unsafe-inline` é necessário para o bootstrap do Next nesta
  versão e deve ser reavaliado no lançamento.
