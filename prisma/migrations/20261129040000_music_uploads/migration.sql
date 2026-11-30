-- Etapa 7: faixas do catálogo ou áudio enviado pelo criador.
-- O clipe de até 30 s é gerado no momento da seleção e guardado em clipKey.

ALTER TABLE "AlbumTrack" ALTER COLUMN "trackId" DROP NOT NULL;

ALTER TABLE "AlbumTrack"
  ADD COLUMN "assetId" TEXT,
  ADD COLUMN "title" TEXT,
  ADD COLUMN "artist" TEXT,
  ADD COLUMN "license" TEXT,
  ADD COLUMN "licenseUrl" TEXT,
  ADD COLUMN "clipKey" TEXT,
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "AlbumTrack_assetId_idx" ON "AlbumTrack"("assetId");

ALTER TABLE "AlbumTrack" ADD CONSTRAINT "AlbumTrack_assetId_fkey"
  FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
