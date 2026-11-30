# Relatório — Etapa 2 — Mídia

**Data:** 2026-11-29
**Status:** concluída no código e nos testes locais; storage real e runner bloqueados.

## O que funciona

- `npm run verify` verde: ESLint, `tsc --noEmit`, 137 testes (2 de integração
  pulados), cobertura e build de produção.
- Pipeline completo em teste: presign → PUT no storage → commit → fila →
  worker → variantes → `READY`, com URLs assinadas na listagem.
- Presign devolve URL `PUT` de 15 minutos e cria o asset `PENDING`. O bucket é
  privado; toda leitura passa por URL `GET` assinada.
- Commit faz `HEAD`, confere tamanho, lê os primeiros 64 bytes e valida magic
  bytes. O worker repete a validação no arquivo inteiro antes de processar.
- Imagens: variantes de 320, 640, 960, 1280, 1600, 1920 e 2560 px em AVIF,
  WebP e JPEG, sem ampliar o original. Blurhash 4×3 e pHash de 64 bits.
- EXIF/GPS/XMP removidos por construção: nenhuma variante usa `withMetadata`,
  e o teste lê os metadados de volta para confirmar ausência de EXIF e
  orientação.
- Áudio: AAC 192k e Opus 96k com `loudnorm=I=-16:TP=-1.5:LRA=11`, waveform de
  1000 buckets em JSON e duração via ffprobe.
- Checksum SHA-256 calculado no worker; se o cliente enviar um checksum, ele é
  conferido e a divergência marca `FAILED`. Commit repetido de asset `READY`
  não duplica variantes; `retry` reenfileira sem duplicar trabalho concorrente.
- Limites por instância: 15 MB por imagem, 50 MB por áudio, 400 imagens e 20
  áudios por álbum. Rate limit de 120 req/min nas rotas de mídia.
- UI `/lab/assets`: upload, polling até estado terminal, preview, waveform,
  dimensões, duração, variantes e erro.
- OpenAPI 3.1 com 18 paths, incluindo presign, commit, retry e listagem.
- Migração `20261129030000_asset_processing` adiciona `attempts`, `waveform` e
  `processedAt`.

## Números

| Métrica                         | Resultado                           |
| ------------------------------- | ----------------------------------- |
| Testes                          | 137 passed, 2 skipped               |
| Testes de mídia                 | 43                                  |
| Cobertura global de statements  | 90,48%                              |
| Cobertura global de branches    | 81,84%                              |
| Cobertura de `src/server/media` | 86,77% statements / 80,23% branches |
| Rotas no build                  | 24                                  |
| Paths no OpenAPI                | 18                                  |

## Pendente (bloqueado pelo ambiente)

| Item                                  | Motivo              | Como validar                                            |
| ------------------------------------- | ------------------- | ------------------------------------------------------- |
| PUT/HEAD/GET assinados em MinIO ou S3 | sem Docker/S3 local | `docker compose up -d minio minio-init` e `/lab/assets` |
| CORS do bucket para o navegador       | depende do MinIO    | `MINIO_API_CORS_ALLOW_ORIGIN=http://localhost:3000`     |
| ffmpeg/ffprobe no runner Alpine       | sem Docker          | build da imagem e upload de áudio real                  |
| Fila entre múltiplas instâncias       | decisão local       | trocar `MediaQueue` por BullMQ/Redis na Etapa 13        |
| CI verde                              | sem git/repositório | push para GitHub                                        |

## Riscos e decisões

1. **Fila em processo.** `MediaQueue` vive na memória do servidor. Um restart
   perde jobs pendentes e múltiplas instâncias não compartilham a fila. O asset
   continua `PENDING`/`PROCESSING` e o `retry` manual recupera; produção
   multi-instância exige fila durável. Registrado para a Etapa 13.
2. **Assets órfãos.** Presigns abandonados ficam `PENDING` e contam no limite do
   álbum. Não há TTL/GC nesta etapa; a limpeza entra na Etapa 13. Os limites
   altos (400/20) reduzem o impacto imediato.
3. **HEIC não é aceito.** O Sharp pré-compilado não garante decodificação HEIC;
   o aceite cobre JPEG, PNG, WebP, GIF e AVIF. Fotos de iPhone em HEIC precisam
   de conversão no cliente ou decoder dedicado antes do lançamento.
4. **GIF animado.** O processamento usa o primeiro frame; a animação é perdida.
   Aceitável para fotos, mas deve ser comunicado ou bloqueado na UI final.
5. **Binários do ffmpeg.** `ffmpeg-static` e `ffprobe-static` são externalizados
   e copiados para o standalone via `outputFileTracingIncludes`; conferi que
   `.next/standalone` contém `ffmpeg.exe` e `ffprobe.exe` no build local. O
   binário é grande (~83 MB) e a execução em Alpine não foi testada sem Docker.
6. **Checksum não deduplica entre assets.** Ele garante integridade e retry
   idempotente, mas dois uploads do mesmo arquivo geram dois assets. Dedupe por
   checksum fica para quando houver GC e cota global.
7. **Loudnorm em passe único.** A normalização atende voz e música sem padrão de
   broadcast; dois passes podem ser avaliados na Etapa 7.
8. **Sem antivírus.** A validação é tipo, tamanho e magic bytes. Arquivos
   polyglot ou exploits de decoder dependem do Sharp/ffmpeg atualizados; varredura
   antivírus entra no endurecimento da Etapa 13.
9. **pHash sem uso decisório.** O hash é calculado e armazenado, mas ainda não
   alimenta busca ou detecção de duplicata.
10. **Rate limit por IP.** Uploads atrás de NAT compartilham o bucket; o limite
    por álbum continua valendo. Ajuste fino fica para a Etapa 13.

## Próximo passo

Etapa 3 — design system: tokens, temas, componentes base acessíveis e página de
amostra. Nenhuma etapa nova começa antes de `npm run verify` continuar verde.
