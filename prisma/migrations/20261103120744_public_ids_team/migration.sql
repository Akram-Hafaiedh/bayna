/*
  Warnings:

  - A unique constraint covering the columns `[publicAssignmentId]` on the table `AccessAssignment` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[publicInviteId]` on the table `AccessInvite` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[publicRoleId]` on the table `AccessRole` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[publicNotificationId]` on the table `Notification` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "AccessAssignment" ADD COLUMN     "publicAssignmentId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "AccessInvite" ADD COLUMN     "publicInviteId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "AccessRole" ADD COLUMN     "publicRoleId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "publicNotificationId" TEXT NOT NULL DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Product" ALTER COLUMN "publicProductId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "TaxRate" ALTER COLUMN "publicTaxId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Warehouse" ALTER COLUMN "publicWarehouseId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- CreateIndex
CREATE UNIQUE INDEX "AccessAssignment_publicAssignmentId_key" ON "AccessAssignment"("publicAssignmentId");

-- CreateIndex
CREATE UNIQUE INDEX "AccessInvite_publicInviteId_key" ON "AccessInvite"("publicInviteId");

-- CreateIndex
CREATE UNIQUE INDEX "AccessRole_publicRoleId_key" ON "AccessRole"("publicRoleId");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_publicNotificationId_key" ON "Notification"("publicNotificationId");
