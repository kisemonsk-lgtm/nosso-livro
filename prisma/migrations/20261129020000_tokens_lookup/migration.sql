-- AlterTable
ALTER TABLE "Album" ADD COLUMN     "editTokenLookup" TEXT,
ADD COLUMN     "publicTokenExpiresAt" TIMESTAMP(3),
ADD COLUMN     "publicTokenLookup" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Album_publicTokenLookup_key" ON "Album"("publicTokenLookup");

-- CreateIndex
CREATE UNIQUE INDEX "Album_editTokenLookup_key" ON "Album"("editTokenLookup");
