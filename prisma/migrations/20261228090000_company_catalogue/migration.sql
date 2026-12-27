-- Products, taxes and warehouses belong to the company. A shop lists a product at its own price ("ShopListing",
-- the old "Product" table) and sells from the warehouses it is linked to ("ShopWarehouse").
--
-- Two shops of a company that list the same catalogue item, sold the same way, now share one product. It takes the
-- details of the oldest listing that is not in the Trash; what that one leaves empty comes from the next. Every
-- shop keeps its price before tax, its stock and its price history. What a merge replaced (a cost, a tax) is
-- written to the activity history.
-- The new product has the id of the listing it comes from, so rows that point to it need no change.

-- All or nothing: Prisma does not open a transaction itself
BEGIN;

-- Dates, authors and the append-only histories stay as they are while rows move
ALTER TABLE "Product" DISABLE TRIGGER USER;
ALTER TABLE "ProductPack" DISABLE TRIGGER USER;
ALTER TABLE "ProductTax" DISABLE TRIGGER USER;
ALTER TABLE "TaxRate" DISABLE TRIGGER USER;
ALTER TABLE "Warehouse" DISABLE TRIGGER USER;
ALTER TABLE "StockLevel" DISABLE TRIGGER USER;
ALTER TABLE "StockMovement" DISABLE TRIGGER USER;
ALTER TABLE "OrderItem" DISABLE TRIGGER USER;
ALTER TABLE "CatalogSuggestion" DISABLE TRIGGER USER;

-- 1. The old tables become the shops' side -------------------------------------------------------------------
ALTER TABLE "CatalogSuggestion" DROP CONSTRAINT "CatalogSuggestion_productId_fkey";
ALTER TABLE "OrderItem" DROP CONSTRAINT "OrderItem_productId_fkey";
ALTER TABLE "ProductPack" DROP CONSTRAINT "ProductPack_productId_fkey";
ALTER TABLE "ProductTax" DROP CONSTRAINT "ProductTax_productId_fkey";
ALTER TABLE "StockLevel" DROP CONSTRAINT "StockLevel_productId_fkey";
ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_productId_fkey";

ALTER TABLE "Product" RENAME TO "ShopListing";
ALTER TABLE "ShopListing" RENAME COLUMN "publicProductId" TO "publicListingId";
ALTER TABLE "ShopListing" RENAME CONSTRAINT "Product_pkey" TO "ShopListing_pkey";
ALTER TABLE "ShopListing" RENAME CONSTRAINT "Product_shopId_fkey" TO "ShopListing_shopId_fkey";
ALTER TABLE "ShopListing" RENAME CONSTRAINT "Product_priceTtc_not_negative" TO "ShopListing_priceTtc_not_negative";
ALTER INDEX "Product_publicProductId_key" RENAME TO "ShopListing_publicListingId_key";
DROP INDEX "Product_one_listing_per_content";
DROP INDEX "Product_shopId_catalogItemId_idx";
DROP INDEX "Product_shopId_idx";
DROP INDEX "Product_catalogItemId_idx";
DROP INDEX "Product_categoryId_idx";
DROP INDEX "Product_name_idx";

ALTER TABLE "ProductPack" RENAME TO "ListingPack";
ALTER TABLE "ListingPack" RENAME COLUMN "productId" TO "listingId";
ALTER TABLE "ListingPack" RENAME CONSTRAINT "ProductPack_pkey" TO "ListingPack_pkey";
ALTER TABLE "ListingPack" RENAME CONSTRAINT "ProductPack_price_positive" TO "ListingPack_price_positive";
DROP INDEX "ProductPack_productId_size_key";
DROP INDEX "ProductPack_publicPackId_key";

ALTER TABLE "PriceHistory" RENAME COLUMN "productId" TO "listingId";
ALTER TABLE "PriceHistory" RENAME CONSTRAINT "PriceHistory_productId_fkey" TO "PriceHistory_listingId_fkey";
ALTER INDEX "PriceHistory_productId_createdAt_idx" RENAME TO "PriceHistory_listingId_createdAt_idx";
ALTER TABLE "EstimateLine" RENAME COLUMN "productId" TO "listingId";
ALTER TABLE "EstimateLine" RENAME CONSTRAINT "EstimateLine_productId_fkey" TO "EstimateLine_listingId_fkey";
ALTER INDEX "EstimateLine_productId_idx" RENAME TO "EstimateLine_listingId_idx";

-- 2. The company's tables ------------------------------------------------------------------------------------
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "publicProductId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16),
    "companyId" TEXT NOT NULL,
    "catalogItemId" TEXT,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "description" TEXT,
    "brand" TEXT,
    "sku" TEXT,
    "unit" TEXT NOT NULL DEFAULT 'PIECE',
    "contentQty" DECIMAL(14,3),
    "contentUnit" TEXT,
    "costPrice" DECIMAL(12,3),
    "taxExempt" BOOLEAN NOT NULL DEFAULT false,
    "categoryId" TEXT,
    "images" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProductPack" (
    "id" TEXT NOT NULL,
    "publicPackId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16),
    "productId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "size" DECIMAL(14,3) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "ProductPack_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ShopWarehouse" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "ShopWarehouse_pkey" PRIMARY KEY ("id")
);

-- 3. Taxes: the same tax in two shops becomes one. A tax with the same name but another value keeps its own row,
--    with the shop's name added.
ALTER TABLE "TaxRate" ADD COLUMN "companyId" TEXT;
UPDATE "TaxRate" t SET "companyId" = s."companyId" FROM "Shop" s WHERE s."id" = t."shopId";
DROP INDEX "TaxRate_shopId_name_key";
DROP INDEX "TaxRate_shopId_sortOrder_idx";

CREATE TEMP TABLE tax_map ON COMMIT DROP AS
SELECT t."id" AS old_id,
       first_value(t."id") OVER (PARTITION BY t."companyId", lower(t."name"), t."kind", t."value", t."appliesOn", t."isActive" ORDER BY s."createdAt", s."id") AS new_id
FROM "TaxRate" t JOIN "Shop" s ON s."id" = t."shopId";

DELETE FROM "ProductTax" pt USING tax_map m, "ProductTax" other
WHERE m.old_id = pt."taxRateId" AND m.new_id <> m.old_id AND other."productId" = pt."productId" AND other."taxRateId" = m.new_id;
UPDATE "ProductTax" pt SET "taxRateId" = m.new_id FROM tax_map m WHERE m.old_id = pt."taxRateId" AND m.new_id <> m.old_id;
DELETE FROM "TaxRate" t USING tax_map m WHERE m.old_id = t."id" AND m.new_id <> m.old_id;

UPDATE "TaxRate" t SET "name" = t."name" || ' (' || s."name" || CASE WHEN x.same_shop_name > 1 THEN ' ' || t."publicTaxId" ELSE '' END || ')'
FROM "Shop" s,
     (SELECT t2."id", row_number() OVER (PARTITION BY t2."companyId", lower(t2."name") ORDER BY s2."createdAt", s2."id") AS n,
             count(*) OVER (PARTITION BY t2."companyId", lower(t2."name"), s2."name") AS same_shop_name
      FROM "TaxRate" t2 JOIN "Shop" s2 ON s2."id" = t2."shopId") x
WHERE s."id" = t."shopId" AND x."id" = t."id" AND x.n > 1;

UPDATE "TaxRate" t SET "sortOrder" = x.n - 1
FROM (SELECT t2."id", row_number() OVER (PARTITION BY t2."companyId" ORDER BY s."createdAt", s."id", t2."sortOrder", t2."createdAt", t2."id") AS n
      FROM "TaxRate" t2 JOIN "Shop" s ON s."id" = t2."shopId") x
WHERE x."id" = t."id";

ALTER TABLE "TaxRate" DROP COLUMN "shopId", ALTER COLUMN "companyId" SET NOT NULL;
CREATE UNIQUE INDEX "TaxRate_companyId_name_key" ON "TaxRate"("companyId", "name");
CREATE INDEX "TaxRate_companyId_sortOrder_idx" ON "TaxRate"("companyId", "sortOrder");
ALTER TABLE "TaxRate" ADD CONSTRAINT "TaxRate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 4. Which listing becomes which product ---------------------------------------------------------------------
CREATE TEMP TABLE listing_map ON COMMIT DROP AS
SELECT l."id" AS listing_id, s."companyId" AS company_id, s."name" AS shop_name,
       CASE WHEN l."catalogItemId" IS NULL THEN l."id"
            ELSE first_value(l."id") OVER (same) END AS product_id,
       CASE WHEN l."catalogItemId" IS NULL THEN 1 ELSE row_number() OVER (same) END AS rank,
       (l."taxExempt" OR EXISTS (SELECT 1 FROM "ProductTax" pt WHERE pt."productId" = l."id")) AS tax_decided
FROM "ShopListing" l JOIN "Shop" s ON s."id" = l."shopId"
WINDOW same AS (PARTITION BY s."companyId", l."catalogItemId", l."unit", l."contentQty", l."contentUnit"
                ORDER BY (l."deletedAt" IS NOT NULL), l."createdAt", s."createdAt", l."id");

-- The listing whose tax choice the product keeps: the first that has one
CREATE TEMP TABLE tax_source ON COMMIT DROP AS
SELECT DISTINCT ON (product_id) product_id, listing_id FROM listing_map ORDER BY product_id, (NOT tax_decided), rank;

INSERT INTO "Product" ("id", "publicProductId", "companyId", "catalogItemId", "name", "nameAr", "description", "brand", "sku", "unit",
                       "contentQty", "contentUnit", "costPrice", "taxExempt", "categoryId", "images", "createdAt", "updatedAt", "createdById", "updatedById")
SELECT p."id", p."publicListingId", m.company_id, p."catalogItemId", p."name",
       (SELECT l."nameAr" FROM listing_map x JOIN "ShopListing" l ON l."id" = x.listing_id WHERE x.product_id = p."id" AND l."nameAr" IS NOT NULL ORDER BY x.rank LIMIT 1),
       (SELECT l."description" FROM listing_map x JOIN "ShopListing" l ON l."id" = x.listing_id WHERE x.product_id = p."id" AND l."description" IS NOT NULL ORDER BY x.rank LIMIT 1),
       (SELECT l."brand" FROM listing_map x JOIN "ShopListing" l ON l."id" = x.listing_id WHERE x.product_id = p."id" AND l."brand" IS NOT NULL ORDER BY x.rank LIMIT 1),
       (SELECT l."sku" FROM listing_map x JOIN "ShopListing" l ON l."id" = x.listing_id WHERE x.product_id = p."id" AND l."sku" IS NOT NULL ORDER BY x.rank LIMIT 1),
       p."unit", p."contentQty", p."contentUnit",
       (SELECT l."costPrice" FROM listing_map x JOIN "ShopListing" l ON l."id" = x.listing_id WHERE x.product_id = p."id" AND l."costPrice" IS NOT NULL ORDER BY x.rank LIMIT 1),
       src."taxExempt", p."categoryId",
       coalesce((SELECT l."images" FROM listing_map x JOIN "ShopListing" l ON l."id" = x.listing_id WHERE x.product_id = p."id" AND cardinality(l."images") > 0 ORDER BY x.rank LIMIT 1), '{}'),
       p."createdAt", p."updatedAt", p."createdById", p."updatedById"
FROM "ShopListing" p
JOIN listing_map m ON m.listing_id = p."id" AND m.product_id = p."id"
JOIN tax_source t ON t.product_id = p."id"
JOIN "ShopListing" src ON src."id" = t.listing_id;

-- Kept until step 8, to say in the history what a merge replaced
CREATE TEMP TABLE merged ON COMMIT DROP AS
SELECT m.listing_id, m.product_id, l."shopId" AS shop_id, first_shop.shop_name AS kept_shop,
       l."name", l."nameAr", l."description", l."brand", l."sku", l."costPrice", l."images", l."priceTtc",
       CASE WHEN l."taxExempt" THEN 'Tax exempt'
            ELSE coalesce((SELECT string_agg(r."name", ', ' ORDER BY r."sortOrder") FROM "ProductTax" pt JOIN "TaxRate" r ON r."id" = pt."taxRateId" WHERE pt."productId" = l."id"), 'Tax to set') END AS taxes
FROM listing_map m
JOIN "ShopListing" l ON l."id" = m.listing_id
JOIN listing_map first_shop ON first_shop.listing_id = m.product_id
WHERE EXISTS (SELECT 1 FROM listing_map o WHERE o.product_id = m.product_id AND o.listing_id <> m.listing_id);

-- 5. Taxes, stock, orders and suggestions follow the product --------------------------------------------------
DELETE FROM "ProductTax" pt USING listing_map m, tax_source t
WHERE m.listing_id = pt."productId" AND t.product_id = m.product_id AND t.listing_id <> pt."productId";
UPDATE "ProductTax" pt SET "productId" = m.product_id FROM listing_map m WHERE m.listing_id = pt."productId" AND m.product_id <> m.listing_id;
UPDATE "StockLevel" x SET "productId" = m.product_id FROM listing_map m WHERE m.listing_id = x."productId" AND m.product_id <> m.listing_id;
UPDATE "StockMovement" x SET "productId" = m.product_id FROM listing_map m WHERE m.listing_id = x."productId" AND m.product_id <> m.listing_id;
UPDATE "OrderItem" x SET "productId" = m.product_id FROM listing_map m WHERE m.listing_id = x."productId" AND m.product_id <> m.listing_id;
-- One request per product: the first keeps the link
UPDATE "CatalogSuggestion" x SET "productId" = NULL FROM (
    SELECT c."id", row_number() OVER (PARTITION BY m.product_id ORDER BY m.rank) AS n FROM "CatalogSuggestion" c JOIN listing_map m ON m.listing_id = c."productId"
) d WHERE d."id" = x."id" AND d.n > 1;
UPDATE "CatalogSuggestion" x SET "productId" = m.product_id FROM listing_map m WHERE m.listing_id = x."productId" AND m.product_id <> m.listing_id;

-- 6. Packs: the name and size belong to the product, the price to the shop -------------------------------------
INSERT INTO "ProductPack" ("id", "publicPackId", "productId", "name", "size", "sortOrder", "createdAt", "updatedAt", "createdById", "updatedById")
SELECT DISTINCT ON (m.product_id, k."size") k."id", k."publicPackId", m.product_id, k."name", k."size", k."sortOrder", k."createdAt", k."updatedAt", k."createdById", k."updatedById"
FROM "ListingPack" k JOIN listing_map m ON m.listing_id = k."listingId"
ORDER BY m.product_id, k."size", m.rank;

ALTER TABLE "ListingPack" ADD COLUMN "packId" TEXT;
UPDATE "ListingPack" k SET "packId" = p."id"
FROM listing_map m, "ProductPack" p
WHERE m.listing_id = k."listingId" AND p."productId" = m.product_id AND p."size" = k."size";
ALTER TABLE "ListingPack" DROP COLUMN "publicPackId", DROP COLUMN "name", DROP COLUMN "size", DROP COLUMN "sortOrder", ALTER COLUMN "packId" SET NOT NULL;

-- 7. The listings let go of what is the product's -------------------------------------------------------------
ALTER TABLE "ShopListing" ADD COLUMN "productId" TEXT;
UPDATE "ShopListing" l SET "productId" = m.product_id FROM listing_map m WHERE m.listing_id = l."id";
ALTER TABLE "ShopListing" ALTER COLUMN "productId" SET NOT NULL,
    DROP COLUMN "catalogItemId", DROP COLUMN "name", DROP COLUMN "nameAr", DROP COLUMN "description", DROP COLUMN "brand", DROP COLUMN "sku",
    DROP COLUMN "unit", DROP COLUMN "contentQty", DROP COLUMN "contentUnit", DROP COLUMN "costPrice", DROP COLUMN "taxExempt",
    DROP COLUMN "categoryId", DROP COLUMN "images";

-- Warehouses: each shop starts linked to the ones it had
ALTER TABLE "Warehouse" ADD COLUMN "companyId" TEXT;
UPDATE "Warehouse" w SET "companyId" = s."companyId" FROM "Shop" s WHERE s."id" = w."shopId";
INSERT INTO "ShopWarehouse" ("id", "shopId", "warehouseId", "isDefault", "createdAt", "updatedAt", "createdById", "updatedById")
SELECT gen_random_uuid()::text, w."shopId", w."id", w."isDefault" AND w."archivedAt" IS NULL, w."createdAt", w."updatedAt", w."createdById", w."updatedById"
FROM "Warehouse" w;
DROP INDEX "Warehouse_one_default_per_shop";
DROP INDEX "Warehouse_shopId_idx";
ALTER TABLE "Warehouse" DROP COLUMN "shopId", DROP COLUMN "isDefault", ALTER COLUMN "companyId" SET NOT NULL;

-- Keys and indexes
CREATE UNIQUE INDEX "Product_publicProductId_key" ON "Product"("publicProductId");
CREATE INDEX "Product_companyId_catalogItemId_idx" ON "Product"("companyId", "catalogItemId");
CREATE INDEX "Product_catalogItemId_idx" ON "Product"("catalogItemId");
CREATE INDEX "Product_categoryId_idx" ON "Product"("categoryId");
CREATE INDEX "Product_name_idx" ON "Product"("name");
CREATE UNIQUE INDEX "ProductPack_publicPackId_key" ON "ProductPack"("publicPackId");
CREATE UNIQUE INDEX "ProductPack_productId_size_key" ON "ProductPack"("productId", "size");
CREATE UNIQUE INDEX "ListingPack_listingId_packId_key" ON "ListingPack"("listingId", "packId");
CREATE INDEX "ListingPack_packId_idx" ON "ListingPack"("packId");
CREATE UNIQUE INDEX "ShopListing_shopId_productId_key" ON "ShopListing"("shopId", "productId");
CREATE INDEX "ShopListing_productId_idx" ON "ShopListing"("productId");
CREATE UNIQUE INDEX "ShopWarehouse_shopId_warehouseId_key" ON "ShopWarehouse"("shopId", "warehouseId");
CREATE INDEX "ShopWarehouse_warehouseId_idx" ON "ShopWarehouse"("warehouseId");
CREATE UNIQUE INDEX "ShopWarehouse_one_default_per_shop" ON "ShopWarehouse" ("shopId") WHERE "isDefault";
CREATE INDEX "Warehouse_companyId_idx" ON "Warehouse"("companyId");

ALTER TABLE "Product" ADD CONSTRAINT "Product_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Product" ADD CONSTRAINT "Product_catalogItemId_fkey" FOREIGN KEY ("catalogItemId") REFERENCES "CatalogItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Product" ADD CONSTRAINT "Product_unit_fkey" FOREIGN KEY ("unit") REFERENCES "Unit"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Product" ADD CONSTRAINT "Product_contentUnit_fkey" FOREIGN KEY ("contentUnit") REFERENCES "Unit"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Product" ADD CONSTRAINT "Product_content_complete" CHECK (("contentQty" IS NULL) = ("contentUnit" IS NULL) AND ("contentQty" IS NULL OR "contentQty" > 0));
ALTER TABLE "ProductPack" ADD CONSTRAINT "ProductPack_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductPack" ADD CONSTRAINT "ProductPack_size_positive" CHECK ("size" > 0);
ALTER TABLE "ListingPack" ADD CONSTRAINT "ListingPack_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "ShopListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ListingPack" ADD CONSTRAINT "ListingPack_packId_fkey" FOREIGN KEY ("packId") REFERENCES "ProductPack"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShopListing" ADD CONSTRAINT "ShopListing_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShopWarehouse" ADD CONSTRAINT "ShopWarehouse_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShopWarehouse" ADD CONSTRAINT "ShopWarehouse_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Warehouse" ADD CONSTRAINT "Warehouse_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CatalogSuggestion" ADD CONSTRAINT "CatalogSuggestion_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ProductTax" ADD CONSTRAINT "ProductTax_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockLevel" ADD CONSTRAINT "StockLevel_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 8. Merged products: the price with tax follows the taxes the product kept (the same arithmetic as computePrice in
--    lib/pricing/price-rules.ts), and the history says what each shop had before ----------------------------------
CREATE FUNCTION pg_temp.price_with_tax(base numeric, size numeric, product text) RETURNS numeric LANGUAGE plpgsql AS $fn$
DECLARE r record; running numeric := base; amount numeric;
BEGIN
  IF (SELECT "taxExempt" FROM "Product" WHERE "id" = product) THEN RETURN base; END IF;
  FOR r IN SELECT t.* FROM "ProductTax" pt JOIN "TaxRate" t ON t."id" = pt."taxRateId"
           WHERE pt."productId" = product AND t."isActive" ORDER BY t."sortOrder", t."createdAt", t."id"
  LOOP
    amount := CASE WHEN r."kind" = 'FIXED' THEN round(r."value" * size, 3)
                   ELSE round((CASE WHEN r."appliesOn" = 'RUNNING' THEN running ELSE base END) * r."value" / 100, 3) END;
    running := running + amount;
  END LOOP;
  RETURN running;
END
$fn$;

UPDATE "ShopListing" l SET "priceTtc" = pg_temp.price_with_tax(l."price", 1, l."productId")
WHERE l."id" IN (SELECT listing_id FROM merged) AND l."priceTtc" <> pg_temp.price_with_tax(l."price", 1, l."productId");
UPDATE "ListingPack" k SET "priceTtc" = pg_temp.price_with_tax(k."price", p."size", p."productId")
FROM "ProductPack" p WHERE p."id" = k."packId" AND k."listingId" IN (SELECT listing_id FROM merged);
INSERT INTO "PriceHistory" ("shopId", "listingId", "price", "priceTtc", "reason", "updatedAt")
SELECT l."shopId", l."id", l."price", l."priceTtc", 'TAX', timezone('UTC', now())
FROM "ShopListing" l JOIN merged m ON m.listing_id = l."id" WHERE m."priceTtc" <> l."priceTtc";

INSERT INTO "ActivityLog" ("id", "createdAt", "entityType", "entityId", "shopId", "action", "changes", "note", "source")
SELECT gen_random_uuid()::text, timezone('UTC', now()), 'Product', d.product_id, d.shop_id, 'UPDATE', d.changes,
       CASE WHEN d.listing_id = d.product_id THEN 'Now shared with the other shops of the company' ELSE 'Now shared with ' || d.kept_shop || ', which had the same product' END,
       'SYSTEM'
FROM (
    SELECT m.listing_id, m.product_id, m.shop_id, m.kept_shop,
           (SELECT coalesce(jsonb_agg(jsonb_build_object('field', c.field, 'from', c.had, 'to', c.has)), '[]'::jsonb) FROM (VALUES
               ('name', to_jsonb(m."name"), to_jsonb(p."name")), ('nameAr', to_jsonb(m."nameAr"), to_jsonb(p."nameAr")),
               ('description', to_jsonb(m."description"), to_jsonb(p."description")), ('brand', to_jsonb(m."brand"), to_jsonb(p."brand")),
               ('sku', to_jsonb(m."sku"), to_jsonb(p."sku")), ('costPrice', to_jsonb(m."costPrice"), to_jsonb(p."costPrice")),
               ('images', to_jsonb(coalesce(m."images", '{}')), to_jsonb(p."images")),
               ('taxes', to_jsonb(m.taxes), to_jsonb(CASE WHEN p."taxExempt" THEN 'Tax exempt' ELSE coalesce((SELECT string_agg(r."name", ', ' ORDER BY r."sortOrder") FROM "ProductTax" pt JOIN "TaxRate" r ON r."id" = pt."taxRateId" WHERE pt."productId" = p."id"), 'Tax to set') END)),
               ('priceTtc', to_jsonb(m."priceTtc"), to_jsonb(l."priceTtc"))
           ) AS c(field, had, has) WHERE c.had IS DISTINCT FROM c.has) AS changes
    FROM merged m JOIN "Product" p ON p."id" = m.product_id JOIN "ShopListing" l ON l."id" = m.listing_id
) d;

-- 9. The audit triggers ----------------------------------------------------------------------------------------
ALTER TABLE "ShopListing" ENABLE TRIGGER USER;
ALTER TABLE "ListingPack" ENABLE TRIGGER USER;
ALTER TABLE "ProductTax" ENABLE TRIGGER USER;
ALTER TABLE "TaxRate" ENABLE TRIGGER USER;
ALTER TABLE "Warehouse" ENABLE TRIGGER USER;
ALTER TABLE "StockLevel" ENABLE TRIGGER USER;
ALTER TABLE "StockMovement" ENABLE TRIGGER USER;
ALTER TABLE "OrderItem" ENABLE TRIGGER USER;
ALTER TABLE "CatalogSuggestion" ENABLE TRIGGER USER;
SELECT audit_attach('Product');
SELECT audit_attach('ProductPack');
SELECT audit_attach('ShopWarehouse');

COMMIT;
