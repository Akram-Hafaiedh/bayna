-- Units become rows the platform team manages, quantities take decimals, a product can say what its package holds,
-- and a shop can sell packs (a pallet of 40 bags). No existing value changes: the old unit names are the codes.

-- A table and a type cannot share a name, so the old list steps aside first
ALTER TYPE "Unit" RENAME TO "Unit_old";

-- CreateEnum
CREATE TYPE "UnitKind" AS ENUM ('COUNT', 'WEIGHT', 'LENGTH', 'AREA', 'VOLUME');

-- CreateTable
CREATE TABLE "Unit" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "labelFr" TEXT NOT NULL,
    "labelAr" TEXT NOT NULL,
    "kind" "UnitKind" NOT NULL DEFAULT 'COUNT',
    "factor" DECIMAL(14,6) NOT NULL DEFAULT 1,
    "decimals" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Unit_code_key" ON "Unit"("code");

-- The units every database starts with. A platform team member can add more from the admin area.
INSERT INTO "Unit" ("id", "code", "name", "labelEn", "labelFr", "labelAr", "kind", "factor", "decimals", "sortOrder", "updatedAt") VALUES
  ('unit_piece', 'PIECE', 'Piece', 'piece', 'pièce', 'قطعة', 'COUNT', 1, 0, 0, now()),
  ('unit_bag', 'BAG', 'Bag', 'bag', 'sac', 'كيس', 'COUNT', 1, 0, 1, now()),
  ('unit_box', 'BOX', 'Box', 'box', 'boîte', 'علبة', 'COUNT', 1, 0, 2, now()),
  ('unit_roll', 'ROLL', 'Roll', 'roll', 'rouleau', 'لفة', 'COUNT', 1, 0, 3, now()),
  ('unit_kilogram', 'KILOGRAM', 'Kilogram (kg)', 'kg', 'kg', 'كغ', 'WEIGHT', 1, 3, 4, now()),
  ('unit_ton', 'TON', 'Ton', 'ton', 'tonne', 'طن', 'WEIGHT', 1000, 3, 5, now()),
  ('unit_meter', 'METER', 'Meter (m)', 'm', 'm', 'م', 'LENGTH', 1, 2, 6, now()),
  ('unit_square_meter', 'SQUARE_METER', 'Square meter (m²)', 'm²', 'm²', 'م²', 'AREA', 1, 2, 7, now()),
  ('unit_cubic_meter', 'CUBIC_METER', 'Cubic meter (m³)', 'm³', 'm³', 'م³', 'VOLUME', 1, 3, 8, now()),
  ('unit_liter', 'LITER', 'Liter (L)', 'L', 'L', 'ل', 'VOLUME', 0.001, 3, 9, now()),
  ('unit_other', 'OTHER', 'Other', 'unit', 'unité', 'وحدة', 'COUNT', 1, 0, 10, now())
ON CONFLICT ("code") DO NOTHING;

-- DropIndex
DROP INDEX "Product_shopId_catalogItemId_key";

-- DropIndex
DROP INDEX "EstimateLine_estimateId_productId_key";

-- AlterTable
ALTER TABLE "CatalogItem" ADD COLUMN     "compareUnit" TEXT,
ALTER COLUMN "unit" DROP DEFAULT,
ALTER COLUMN "unit" SET DATA TYPE TEXT USING "unit"::text,
ALTER COLUMN "unit" SET DEFAULT 'PIECE';

-- AlterTable
ALTER TABLE "CatalogSuggestion" ALTER COLUMN "unit" DROP DEFAULT,
ALTER COLUMN "unit" SET DATA TYPE TEXT USING "unit"::text,
ALTER COLUMN "unit" SET DEFAULT 'PIECE';

-- AlterTable
ALTER TABLE "StockLevel" ALTER COLUMN "quantity" SET DEFAULT 0,
ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(14,3),
ALTER COLUMN "reorderPoint" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "StockMovement" ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(14,3),
ALTER COLUMN "balanceAfter" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "contentQty" DECIMAL(14,3),
ADD COLUMN     "contentUnit" TEXT,
ALTER COLUMN "unit" DROP DEFAULT,
ALTER COLUMN "unit" SET DATA TYPE TEXT USING "unit"::text,
ALTER COLUMN "unit" SET DEFAULT 'PIECE',
ALTER COLUMN "stock" SET DEFAULT 0,
ALTER COLUMN "stock" SET DATA TYPE DECIMAL(14,3),
ALTER COLUMN "minOrderQty" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "EstimateLine" ADD COLUMN     "packId" TEXT,
ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "contentQty" DECIMAL(14,3),
ADD COLUMN     "contentUnit" TEXT,
ADD COLUMN     "packName" TEXT,
ADD COLUMN     "packSize" DECIMAL(14,3) NOT NULL DEFAULT 1,
ALTER COLUMN "unit" SET DATA TYPE TEXT USING "unit"::text,
ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(14,3);

-- CreateTable
CREATE TABLE "ProductPack" (
    "id" TEXT NOT NULL,
    "publicPackId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16),
    "productId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "size" DECIMAL(14,3) NOT NULL,
    "price" DECIMAL(12,3) NOT NULL,
    "priceTtc" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "ProductPack_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductPack_publicPackId_key" ON "ProductPack"("publicPackId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductPack_productId_size_key" ON "ProductPack"("productId", "size");

-- CreateIndex
CREATE INDEX "Product_shopId_catalogItemId_idx" ON "Product"("shopId", "catalogItemId");

-- CreateIndex
CREATE INDEX "EstimateLine_estimateId_idx" ON "EstimateLine"("estimateId");

-- CreateIndex
CREATE INDEX "EstimateLine_packId_idx" ON "EstimateLine"("packId");

-- AddForeignKey
ALTER TABLE "CatalogItem" ADD CONSTRAINT "CatalogItem_unit_fkey" FOREIGN KEY ("unit") REFERENCES "Unit"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatalogItem" ADD CONSTRAINT "CatalogItem_compareUnit_fkey" FOREIGN KEY ("compareUnit") REFERENCES "Unit"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatalogSuggestion" ADD CONSTRAINT "CatalogSuggestion_unit_fkey" FOREIGN KEY ("unit") REFERENCES "Unit"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductPack" ADD CONSTRAINT "ProductPack_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_unit_fkey" FOREIGN KEY ("unit") REFERENCES "Unit"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_contentUnit_fkey" FOREIGN KEY ("contentUnit") REFERENCES "Unit"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstimateLine" ADD CONSTRAINT "EstimateLine_packId_fkey" FOREIGN KEY ("packId") REFERENCES "ProductPack"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_unit_fkey" FOREIGN KEY ("unit") REFERENCES "Unit"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_contentUnit_fkey" FOREIGN KEY ("contentUnit") REFERENCES "Unit"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

DROP TYPE "Unit_old";

SELECT audit_attach('Unit');
SELECT audit_attach('ProductPack', 'priceTtc');

ALTER TABLE "Unit" ADD CONSTRAINT "Unit_factor_positive" CHECK ("factor" > 0 AND ("kind" <> 'COUNT' OR "factor" = 1));
ALTER TABLE "Unit" ADD CONSTRAINT "Unit_decimals_range" CHECK ("decimals" BETWEEN 0 AND 3);

ALTER TABLE "ProductPack" ADD CONSTRAINT "ProductPack_size_positive" CHECK ("size" > 0);
ALTER TABLE "ProductPack" ADD CONSTRAINT "ProductPack_price_positive" CHECK ("price" > 0 AND "priceTtc" >= 0);

-- What a package holds: an amount and its unit, or neither.
ALTER TABLE "Product" ADD CONSTRAINT "Product_content_complete"
  CHECK (("contentQty" IS NULL) = ("contentUnit" IS NULL) AND ("contentQty" IS NULL OR "contentQty" > 0));
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_content_complete"
  CHECK (("contentQty" IS NULL) = ("contentUnit" IS NULL));
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_packSize_positive" CHECK ("packSize" > 0);

-- A shop lists a catalogue item once per content; two rows with no content count as the same.
CREATE UNIQUE INDEX "Product_one_listing_per_content" ON "Product" ("shopId", "catalogItemId", "contentQty", "contentUnit")
  NULLS NOT DISTINCT WHERE "catalogItemId" IS NOT NULL;

-- The cart holds a product once as single units (no pack), and once per pack.
CREATE UNIQUE INDEX "EstimateLine_one_per_pack" ON "EstimateLine" ("estimateId", "productId", "packId") NULLS NOT DISTINCT;
