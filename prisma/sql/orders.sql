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
  CHECK ("subtotalHt" >= 0 AND "taxTotal" >= 0 AND "deliveryFee" >= 0 AND "totalTtc" >= 0);
ALTER TABLE "OrderShop" ADD CONSTRAINT "OrderShop_total_adds_up"
  CHECK ("totalTtc" = "subtotalHt" + "taxTotal" + "deliveryFee");

ALTER TABLE "Order" ADD CONSTRAINT "Order_amounts_not_negative"
  CHECK ("subtotalHt" >= 0 AND "taxTotal" >= 0 AND "deliveryFee" >= 0 AND "totalTtc" >= 0);
ALTER TABLE "Order" ADD CONSTRAINT "Order_total_adds_up"
  CHECK ("totalTtc" = "subtotalHt" + "taxTotal" + "deliveryFee");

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
