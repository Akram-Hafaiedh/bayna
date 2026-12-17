-- CreateEnum
CREATE TYPE "FulfilmentMethod" AS ENUM ('PICKUP', 'DELIVERY');

-- CreateEnum
CREATE TYPE "OrderShopStatus" AS ENUM ('REQUESTED', 'ACCEPTED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'DECLINED', 'EXPIRED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('OPEN', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "OrderActor" AS ENUM ('BUYER', 'SHOP', 'PLATFORM', 'SYSTEM');

-- CreateTable
CREATE TABLE "Estimate" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "Estimate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstimateLine" (
    "id" TEXT NOT NULL,
    "estimateId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "EstimateLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "publicOrderId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16),
    "orderNumber" SERIAL NOT NULL,
    "buyerId" TEXT NOT NULL,
    "buyerBusinessId" TEXT,
    "status" "OrderStatus" NOT NULL DEFAULT 'OPEN',
    "buyerName" TEXT NOT NULL,
    "buyerPhone" TEXT NOT NULL,
    "buyerEmail" TEXT NOT NULL,
    "buyerCompanyName" TEXT,
    "buyerTaxId" TEXT,
    "billingAddress" TEXT,
    "deliveryAddress" TEXT,
    "deliveryCity" TEXT,
    "deliveryGovernorate" TEXT,
    "deliveryLatitude" DOUBLE PRECISION,
    "deliveryLongitude" DOUBLE PRECISION,
    "buyerNote" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'TND',
    "subtotalHt" DECIMAL(12,3) NOT NULL,
    "taxTotal" DECIMAL(12,3) NOT NULL,
    "totalTtc" DECIMAL(12,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderShop" (
    "id" TEXT NOT NULL,
    "publicOrderShopId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16),
    "orderId" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "status" "OrderShopStatus" NOT NULL DEFAULT 'REQUESTED',
    "fulfilment" "FulfilmentMethod" NOT NULL,
    "shopName" TEXT NOT NULL,
    "shopPhone" TEXT,
    "pickupAddress" TEXT,
    "warehouseId" TEXT,
    "assignedToId" TEXT,
    "expiresAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "subtotalHt" DECIMAL(12,3) NOT NULL,
    "taxTotal" DECIMAL(12,3) NOT NULL,
    "totalTtc" DECIMAL(12,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "OrderShop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "orderShopId" TEXT NOT NULL,
    "productId" TEXT,
    "productName" TEXT NOT NULL,
    "sku" TEXT,
    "unit" "Unit" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPriceHt" DECIMAL(12,3) NOT NULL,
    "unitPriceTtc" DECIMAL(12,3) NOT NULL,
    "lineSubtotalHt" DECIMAL(12,3) NOT NULL,
    "lineTaxTotal" DECIMAL(12,3) NOT NULL,
    "lineTotalTtc" DECIMAL(12,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItemTax" (
    "id" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "TaxKind" NOT NULL,
    "value" DECIMAL(12,4) NOT NULL,
    "appliesOn" "TaxAppliesOn" NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "amount" DECIMAL(12,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "OrderItemTax_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderStatusHistory" (
    "id" TEXT NOT NULL,
    "orderShopId" TEXT NOT NULL,
    "fromStatus" "OrderShopStatus",
    "toStatus" "OrderShopStatus" NOT NULL,
    "actor" "OrderActor" NOT NULL,
    "note" TEXT,
    "customerVisible" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "OrderStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Estimate_buyerId_key" ON "Estimate"("buyerId");

-- CreateIndex
CREATE INDEX "EstimateLine_productId_idx" ON "EstimateLine"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "EstimateLine_estimateId_productId_key" ON "EstimateLine"("estimateId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_publicOrderId_key" ON "Order"("publicOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_orderNumber_key" ON "Order"("orderNumber");

-- CreateIndex
CREATE INDEX "Order_buyerId_createdAt_idx" ON "Order"("buyerId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_buyerBusinessId_idx" ON "Order"("buyerBusinessId");

-- CreateIndex
CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OrderShop_publicOrderShopId_key" ON "OrderShop"("publicOrderShopId");

-- CreateIndex
CREATE INDEX "OrderShop_shopId_status_createdAt_idx" ON "OrderShop"("shopId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "OrderShop_status_expiresAt_idx" ON "OrderShop"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "OrderShop_warehouseId_idx" ON "OrderShop"("warehouseId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderShop_orderId_shopId_key" ON "OrderShop"("orderId", "shopId");

-- CreateIndex
CREATE INDEX "OrderItem_orderShopId_idx" ON "OrderItem"("orderShopId");

-- CreateIndex
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");

-- CreateIndex
CREATE INDEX "OrderItemTax_orderItemId_idx" ON "OrderItemTax"("orderItemId");

-- CreateIndex
CREATE INDEX "OrderStatusHistory_orderShopId_createdAt_idx" ON "OrderStatusHistory"("orderShopId", "createdAt");

-- AddForeignKey
ALTER TABLE "Estimate" ADD CONSTRAINT "Estimate_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstimateLine" ADD CONSTRAINT "EstimateLine_estimateId_fkey" FOREIGN KEY ("estimateId") REFERENCES "Estimate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstimateLine" ADD CONSTRAINT "EstimateLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_buyerBusinessId_fkey" FOREIGN KEY ("buyerBusinessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderShop" ADD CONSTRAINT "OrderShop_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderShop" ADD CONSTRAINT "OrderShop_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderShop" ADD CONSTRAINT "OrderShop_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderShopId_fkey" FOREIGN KEY ("orderShopId") REFERENCES "OrderShop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItemTax" ADD CONSTRAINT "OrderItemTax_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT "OrderStatusHistory_orderShopId_fkey" FOREIGN KEY ("orderShopId") REFERENCES "OrderShop"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Orders (R5): hand-written SQL for Estimate, Order, OrderShop and their child tables.
-- Prisma generates the tables; this adds what it cannot express. For a database that already has the
-- earlier migrations, paste this file at the end of the generated migration. The baseline script
-- (npm run db:baseline) appends every file in prisma/sql/ after prisma/audit.sql, in name order.

-- Audit columns on every row. Only the order and its shop slices are logged field by field; the cart and
-- the child rows are stamped only (the slice's status history is the record of what happened).
SELECT audit_attach('Order');
SELECT audit_attach('OrderShop');
SELECT audit_attach('Estimate', '', '', false);
SELECT audit_attach('EstimateLine', '', '', false);
SELECT audit_attach('OrderItem', '', '', false);
SELECT audit_attach('OrderItemTax', '', '', false);
SELECT audit_attach('OrderStatusHistory', '', '', false);

ALTER TABLE "EstimateLine" ADD CONSTRAINT "EstimateLine_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_amounts_not_negative"
  CHECK ("unitPriceHt" >= 0 AND "unitPriceTtc" >= 0 AND "lineSubtotalHt" >= 0 AND "lineTaxTotal" >= 0 AND "lineTotalTtc" >= 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_line_total_adds_up"
  CHECK ("lineTotalTtc" = "lineSubtotalHt" + "lineTaxTotal");

ALTER TABLE "OrderShop" ADD CONSTRAINT "OrderShop_amounts_not_negative"
  CHECK ("subtotalHt" >= 0 AND "taxTotal" >= 0 AND "totalTtc" >= 0);
ALTER TABLE "OrderShop" ADD CONSTRAINT "OrderShop_total_adds_up"
  CHECK ("totalTtc" = "subtotalHt" + "taxTotal");

ALTER TABLE "Order" ADD CONSTRAINT "Order_amounts_not_negative"
  CHECK ("subtotalHt" >= 0 AND "taxTotal" >= 0 AND "totalTtc" >= 0);
ALTER TABLE "Order" ADD CONSTRAINT "Order_total_adds_up"
  CHECK ("totalTtc" = "subtotalHt" + "taxTotal");

ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT "OrderStatusHistory_status_changes"
  CHECK ("fromStatus" IS DISTINCT FROM "toStatus");

-- Append-only: history rows are never edited or deleted (like "StockMovement"). A retention or erasure job can
-- lift the guard for one transaction with  SELECT set_config('app.audit_maintenance', 'on', true);
CREATE OR REPLACE FUNCTION order_status_history_guard() RETURNS trigger
LANGUAGE plpgsql AS $fn$
BEGIN
  IF coalesce(current_setting('app.audit_maintenance', true), '') = 'on' THEN
    IF TG_OP = 'UPDATE' THEN
      RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NULL;
  END IF;
  RAISE EXCEPTION 'OrderStatusHistory is append-only (% blocked)', TG_OP USING ERRCODE = '55000';
END
$fn$;

CREATE TRIGGER order_status_history_guard
BEFORE UPDATE OR DELETE ON "OrderStatusHistory"
FOR EACH ROW EXECUTE FUNCTION order_status_history_guard();
