-- AlterTable
ALTER TABLE "articles" ADD COLUMN     "embedding" vector(1536),
ADD COLUMN     "processedAt" TIMESTAMP(3),
ADD COLUMN     "summary" TEXT;

-- CreateIndex
CREATE INDEX "articles_processedAt_idx" ON "articles"("processedAt");
