# ADR 0003 — Mídia assíncrona, derivativos imutáveis e EXIF zero

- **Status:** aceito
- **Data:** 2026-11-29

## Contexto

Fotos de celular chegam com 5–15 MB, orientação EXIF, GPS e metadados de
câmera. O álbum precisa de várias larguras (320–2560), AVIF/WebP/JPEG, blurhash
e pHash. Áudio precisa de AAC + Opus, −16 LUFS e waveform. Processar isso na
request de upload trava a UX e derruba o servidor.

## Decisão

1. **Presign + commit.** O cliente pede uma URL assinada, envia direto ao
   storage S3-compatible, e chama `commit` com o checksum. A API valida magic
   bytes e tamanho antes de criar o `Asset`.
2. **Processamento em worker.** O worker Sharp lê o original, aplica
   `rotate()` (orientação), remove todo EXIF/XMP/IPTC, gera variantes e grava
   `AssetVariant` com chave imutável (`sha256/…`).
3. **Idempotência.** A chave da variante deriva do checksum + parâmetros. Matar
   o worker no meio não deixa estado parcial: `Asset.status` só vira `READY`
   quando todas as variantes existem.
4. **Original descartado** após o processamento, salvo quando o formato de
   entrada é o único vetor (ex.: GIF animado — decisão da Etapa 2).
5. **Áudio** é normalizado para −16 LUFS, com picos limitados, e o waveform é
   um JSON de picos decimados (não uma imagem).

## Consequências

- Upload percebido como instantâneo; o limite de 20 fotos/60 s vem do worker,
  não da request.
- Nenhuma variante pública contém GPS ou número de série.
- Custo de storage cresce com variantes; a Etapa 13 define retenção.
