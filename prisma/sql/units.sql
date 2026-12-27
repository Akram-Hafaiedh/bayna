-- Units and packs: hand-written SQL for Unit, ProductPack and the quantity columns.
-- Prisma generates the tables; this adds what it cannot express. The baseline script (npm run db:baseline)
-- appends every file in prisma/sql/ after prisma/audit.sql, in name order.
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
