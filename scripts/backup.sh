#!/usr/bin/env bash
# Backup mínimo: Postgres + objetos do bucket S3/MinIO.
# Requer pg_dump e aws OU mc. Não faz upload remoto.
set -euo pipefail

: "${DATABASE_URL:?defina DATABASE_URL}"
: "${S3_BUCKET:?defina S3_BUCKET}"

OUT_DIR="${BACKUP_DIR:-backups}"
STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET="$OUT_DIR/$STAMP"

command -v pg_dump >/dev/null 2>&1 || {
  echo "pg_dump não encontrado no PATH." >&2
  exit 1
}

mkdir -p "$TARGET"
pg_dump --format=custom --no-owner --no-privileges \
  --file="$TARGET/postgres.dump" "$DATABASE_URL"

if command -v aws >/dev/null 2>&1; then
  : "${S3_ENDPOINT:?defina S3_ENDPOINT para usar aws}"
  aws --endpoint-url "$S3_ENDPOINT" s3 sync "s3://$S3_BUCKET" "$TARGET/storage"
elif command -v mc >/dev/null 2>&1; then
  mc mirror --overwrite "local/$S3_BUCKET" "$TARGET/storage"
else
  echo "aviso: aws e mc ausentes; banco salvo, storage NÃO copiado." >&2
fi

if command -v sha256sum >/dev/null 2>&1; then
  (cd "$TARGET" && find . -type f -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS)
fi

echo "Backup em $TARGET"
