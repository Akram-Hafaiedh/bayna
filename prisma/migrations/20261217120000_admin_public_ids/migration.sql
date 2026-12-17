-- AlterTable
ALTER TABLE "CatalogItem" ADD COLUMN     "publicCatalogItemId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "publicCategoryId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "CatalogSuggestion" ADD COLUMN     "publicSuggestionId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "ImpersonationSession" ADD COLUMN     "publicImpersonationId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "ContactMessage" ADD COLUMN     "publicMessageId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- CreateIndex
CREATE UNIQUE INDEX "CatalogItem_publicCatalogItemId_key" ON "CatalogItem"("publicCatalogItemId");

-- CreateIndex
CREATE UNIQUE INDEX "Category_publicCategoryId_key" ON "Category"("publicCategoryId");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogSuggestion_publicSuggestionId_key" ON "CatalogSuggestion"("publicSuggestionId");

-- CreateIndex
CREATE UNIQUE INDEX "ImpersonationSession_publicImpersonationId_key" ON "ImpersonationSession"("publicImpersonationId");

-- CreateIndex
CREATE UNIQUE INDEX "ContactMessage_publicMessageId_key" ON "ContactMessage"("publicMessageId");
