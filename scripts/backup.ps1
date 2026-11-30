# Backup mínimo: Postgres + objetos do bucket S3/MinIO.
# Requer pg_dump e aws OU mc. Não faz upload remoto.
param(
  [string]$OutDir = $(if ($env:BACKUP_DIR) { $env:BACKUP_DIR } else { "backups" })
)

$ErrorActionPreference = "Stop"

if (-not $env:DATABASE_URL) { throw "defina DATABASE_URL" }
if (-not $env:S3_BUCKET) { throw "defina S3_BUCKET" }
if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) {
  throw "pg_dump não encontrado no PATH."
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$target = Join-Path $OutDir $stamp
$dump = Join-Path $target "postgres.dump"
New-Item -ItemType Directory -Force -Path $target | Out-Null

pg_dump --format=custom --no-owner --no-privileges `
  --file=$dump $env:DATABASE_URL

if (Get-Command aws -ErrorAction SilentlyContinue) {
  if (-not $env:S3_ENDPOINT) { throw "defina S3_ENDPOINT para usar aws" }
  aws --endpoint-url $env:S3_ENDPOINT s3 sync "s3://$env:S3_BUCKET" (Join-Path $target "storage")
} elseif (Get-Command mc -ErrorAction SilentlyContinue) {
  mc mirror --overwrite "local/$env:S3_BUCKET" (Join-Path $target "storage")
} else {
  Write-Warning "aws e mc ausentes; banco salvo, storage NÃO copiado."
}

Get-ChildItem -Path $target -Recurse -File |
  Get-FileHash -Algorithm SHA256 |
  ForEach-Object { "$($_.Hash)  $($_.Path)" } |
  Set-Content -Path (Join-Path $target "SHA256SUMS")

Write-Host "Backup em $target"
