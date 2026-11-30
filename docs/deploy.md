# Deploy e operação em produção

Este documento descreve uma implantação de referência do Nosso Livro. **Nada
aqui foi executado nesta máquina**: não há Docker, Postgres de produção nem
bucket S3 configurado. A lógica de negócio está testada; a infraestrutura real
precisa ser validada no ambiente de destino.

## 1. Arquitetura

```text
navegador ──HTTPS──> proxy reverso ──> Next.js (standalone, :3000)
                                           ├── Postgres 16
                                           ├── Redis 7
                                           └── S3/MinIO privado
                                                └── mídia assinada (HTTPS)
```

- O app é um único processo Node. A fila de mídia é **em memória**, então rode
  **uma réplica** até trocar a fila por um worker compartilhado.
- Postgres guarda tokens (hash + índice cego), conteúdo, denúncias e auditoria.
- Redis é opcional para o funcionamento, mas necessário para rate limit
  distribuído; o app cai para memória se o Redis oscilar.
- O bucket é privado. O navegador recebe URLs assinadas; o endpoint S3 precisa
  ser alcançável pelo navegador (use um hostname público, não `minio:9000`).
- `ffmpeg`/`ffprobe` vêm de `ffmpeg-static`/`ffprobe-static` dentro da imagem.

## 2. Requisitos

- Node.js 22 (ou a imagem Docker do projeto);
- Postgres 16 com extensão `pgcrypto` se o schema exigir (a migração inicial já
  cobre o necessário);
- Redis 7;
- S3-compatible com bucket privado e CORS para o domínio público;
- proxy reverso com TLS (Caddy, Nginx, Traefik ou o load balancer do provedor);
- domínio público para `PUBLIC_URL` e, de preferência, um subdomínio para a
  mídia (`https://media.exemplo.com`).

## 3. Variáveis

Copie `.env.example` para `.env.production` e ajuste. **Nunca comite** esse
arquivo.

| Variável                | Obrigatória | Observação                                         |
| ----------------------- | ----------- | -------------------------------------------------- |
| `PUBLIC_URL`            | sim         | origem HTTPS pública, sem barra no fim             |
| `APP_SECRET`            | sim         | ≥ 32 chars; assina tokens e índices cegos          |
| `DATABASE_URL`          | sim         | Postgres com `?schema=public`                      |
| `REDIS_URL`             | sim         | `redis://:senha@redis:6379` no Compose             |
| `S3_ENDPOINT`           | sim         | URL pública do S3/MinIO, alcançável pelo navegador |
| `S3_BUCKET`             | sim         | bucket privado                                     |
| `S3_ACCESS_KEY`         | sim         | credencial restrita ao bucket                      |
| `S3_SECRET_KEY`         | sim         | idem                                               |
| `S3_FORCE_PATH_STYLE`   | não         | `true` para MinIO, `false` para AWS                |
| `MAINTENANCE_SECRET`    | recomendada | ≥ 32 chars; sem ela a manutenção responde 503      |
| `RETENTION_*`           | não         | padrões 30/24/30/180 dias                          |
| `LLM_PROVIDER`          | não         | `mock` por padrão; externo exige chave e revisão   |
| `SENTRY_DSN` / `OTEL_*` | não         | transporte de telemetria, se o provedor usar       |

Gere segredos com `openssl rand -hex 32` e guarde no cofre do provedor. Não
reutilize `APP_SECRET` como `MAINTENANCE_SECRET`.

## 4. Opção A — Docker Compose de produção

O arquivo `docker-compose.prod.yml` sobe Postgres, Redis, MinIO, o migrador e o
app, sem expor banco/Redis/MinIO na internet. O app fica em
`127.0.0.1:3000` para o proxy reverso local.

```bash
cp .env.example .env.production
# edite .env.production e exporte as variáveis de infraestrutura:
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
export REDIS_PASSWORD="$(openssl rand -hex 24)"
export MINIO_ROOT_PASSWORD="$(openssl rand -hex 24)"
export S3_PUBLIC_ENDPOINT="https://media.exemplo.com"

docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d db redis minio
docker compose -f docker-compose.prod.yml run --rm minio-init
docker compose -f docker-compose.prod.yml run --rm migrate
docker compose -f docker-compose.prod.yml up -d app
```

O `migrate` também roda automaticamente no `up`; rodar antes permite ver o erro
de migração sem derrubar o app. Confira:

```bash
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1:3000/ready
```

### Proxy e TLS

Aponte o domínio para o proxy. Exemplo de Nginx:

```nginx
server {
  listen 443 ssl http2;
  server_name livro.exemplo.com;

  ssl_certificate     /etc/letsencrypt/live/livro.exemplo.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/livro.exemplo.com/privkey.pem;

  client_max_body_size 1m;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 120s;
  }
}
```

O upload de mídia não passa pelo proxy: o navegador envia direto ao S3 pela URL
assinada. Ainda assim, mantenha um limite de corpo para as rotas JSON (256 KB).

### Mídia

Com MinIO, publique o serviço em um hostname HTTPS separado e configure
`S3_ENDPOINT` com essa URL. O bucket continua privado; o CORS deve permitir
`PUT`/`GET` de `PUBLIC_URL`. Exemplo de CORS:

```json
[
  {
    "AllowedOrigins": ["https://livro.exemplo.com"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

## 5. Opção B — Node standalone

```bash
npm ci
npx prisma generate
npm run build
npx prisma migrate deploy
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public
cd .next/standalone
NODE_ENV=production PORT=3000 node server.js
```

No PowerShell:

```powershell
Copy-Item -Recurse .next\static .next\standalone\.next\static
Copy-Item -Recurse public .next\standalone\public
cd .next\standalone
$env:NODE_ENV = "production"; $env:PORT = "3000"; node server.js
```

Use um supervisor (systemd, PM2, Kubernetes) para reiniciar o processo. A
aplicação não faz daemonização sozinha.

## 6. Ordem de deploy e rollback

1. Faça backup do banco e do bucket (ver `docs/operations.md`).
2. Rode `prisma migrate deploy` em uma janela controlada.
3. Suba a nova imagem/processo e espere `/ready` responder 200.
4. Rode o smoke da seção 8.
5. Só então remova a versão anterior.

As migrações são **forward-only**. Para rollback de código, mantenha a imagem
anterior; para rollback de schema, restaure o backup em uma instância nova e
aponte o app para ela. Nunca edite uma migração já aplicada.

## 7. Observabilidade

| Sinal                           | Como ler                                            | Alerta                             |
| ------------------------------- | --------------------------------------------------- | ---------------------------------- |
| Liveness                        | `GET /health`                                       | sem 200 por 2 min                  |
| Dependências                    | `GET /ready`                                        | 503 por 2 min                      |
| Contagens, retenção e auditoria | `GET /api/v1/maintenance/observability` com a chave | 5xx; `reports.OPEN` alto; warnings |
| Retenção diária                 | log do cron e campo `warnings`                      | qualquer warning                   |
| Erros do processo               | log do provedor (stdout/stderr)                     | taxa de 5xx, reinícios, OOM        |

O snapshot de observabilidade é JSON puxado; não há Prometheus embutido. Ligue
o endpoint ao agente do provedor ou a um cron que grave o JSON. Nunca logue
tokens, `publicTokenHash`, conteúdo de cartas ou descrições de denúncia.

## 8. Smoke pós-deploy

```bash
BASE=https://livro.exemplo.com
curl -fsS "$BASE/" > /dev/null
curl -fsS "$BASE/como-funciona" > /dev/null
curl -fsS "$BASE/confianca" > /dev/null
curl -fsS "$BASE/health"
curl -fsS "$BASE/ready"
curl -fsS "$BASE/api/openapi.json" > /dev/null
```

Depois, no navegador:

1. criar um álbum de teste;
2. enviar uma foto e confirmar que a variante aparece;
3. compor, concluir e publicar;
4. abrir o link em uma janela anônima;
5. abrir a impressão e salvar em PDF;
6. baixar o ZIP e abrir uma foto;
7. denunciar o livro e resolver + despublicar;
8. confirmar que o link antigo devolve 404;
9. apagar o álbum de teste.

## 9. Retenção, backup e incidentes

- Agende `POST /api/v1/maintenance/retention` com `{"dryRun":false}` uma vez por
  dia. O cron e os limites estão em `docs/operations.md`.
- O backup precisa incluir Postgres **e** o bucket. Use `scripts/backup.sh` ou
  `scripts/backup.ps1` e teste a restauração antes de confiar no dump.
- Denúncia e despublicação são o caminho de resposta a conteúdo; exclusão
  definitiva exige o slug e é irreversível.
- Se o link vazar, rotacione. Se o token de edição vazar, trate o álbum como
  comprometido: despublique/purgue e crie outro.

## 10. Checklist de segurança

- [ ] TLS em todo o domínio público, HSTS habilitado (o app já envia em produção).
- [ ] `APP_SECRET` e `MAINTENANCE_SECRET` distintos, no cofre, rotacionáveis.
- [ ] Postgres, Redis e MinIO sem portas públicas.
- [ ] Bucket privado; CORS restrito ao domínio do app.
- [ ] Firewall permitindo apenas 80/443 e SSH restrito.
- [ ] Backup criptografado em repouso, com retenção e teste de restauração.
- [ ] Logs sem tokens, sem conteúdo de cartas e sem descrição de denúncia.
- [ ] Limite de requisições no proxy como segunda camada.
- [ ] Uma réplica do app até a fila de mídia ser compartilhada.
- [ ] `/ready` e `/health` monitorados; alerta de retenção com warnings.

## 11. Limitações conhecidas

- Sem CDN embutida; fotos e clipes saem do S3 assinado.
- Sem fila distribuída: a mídia é processada no processo do app.
- Sem worker separado, sem autoscaling horizontal seguro.
- Sem nonce de CSP; o Next atual exige `unsafe-inline` no bootstrap.
- Sem moderação humana externa; a fila é do criador.
- Sem SLA, sem multi-região, sem recuperação de token de edição.

Essas decisões são conscientes para a versão atual. O relatório
`docs/reports/stage-14.md` registra o que foi verificado e o que ficou pendente.
