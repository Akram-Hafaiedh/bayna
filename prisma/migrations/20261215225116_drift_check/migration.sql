-- AlterTable
ALTER TABLE "AccessAssignment" ALTER COLUMN "publicAssignmentId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "AccessInvite" ALTER COLUMN "publicInviteId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "AccessRole" ALTER COLUMN "publicRoleId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Notification" ALTER COLUMN "publicNotificationId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Order" ALTER COLUMN "publicOrderId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "OrderShop" ALTER COLUMN "publicOrderShopId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Product" ALTER COLUMN "publicProductId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "TaxRate" ALTER COLUMN "publicTaxId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Warehouse" ALTER COLUMN "publicWarehouseId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);
