-- AlterEnum
ALTER TYPE "BillingInvoiceKind" ADD VALUE 'ADD_ON';

-- AlterTable
ALTER TABLE "AccessAssignment" ALTER COLUMN "publicAssignmentId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "AccessInvite" ALTER COLUMN "publicInviteId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "AccessRole" ALTER COLUMN "publicRoleId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "BillingInvoice" ADD COLUMN     "planKey" TEXT;

-- AlterTable
ALTER TABLE "CatalogItem" ALTER COLUMN "publicCatalogItemId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "CatalogSuggestion" ALTER COLUMN "publicSuggestionId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Category" ALTER COLUMN "publicCategoryId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "ContactMessage" ALTER COLUMN "publicMessageId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "ImpersonationSession" ALTER COLUMN "publicImpersonationId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Notification" ALTER COLUMN "publicNotificationId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Order" ALTER COLUMN "publicOrderId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "OrderShop" ALTER COLUMN "publicOrderShopId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Product" ALTER COLUMN "publicProductId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "billingPeriod" TEXT NOT NULL DEFAULT 'monthly';

-- AlterTable
ALTER TABLE "TaxRate" ALTER COLUMN "publicTaxId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- AlterTable
ALTER TABLE "Warehouse" ALTER COLUMN "publicWarehouseId" SET DEFAULT left(replace((gen_random_uuid())::text, '-', ''), 16);

-- CreateTable
CREATE TABLE "BillingInvoiceLine" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "addOnId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitAmount" DECIMAL(12,3) NOT NULL,
    "amount" DECIMAL(12,3) NOT NULL,

    CONSTRAINT "BillingInvoiceLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AddOn" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "limitKey" TEXT NOT NULL,
    "unitQty" INTEGER NOT NULL DEFAULT 1,
    "prices" JSONB NOT NULL DEFAULT '{}',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "AddOn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionAddOn" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "addOnId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "SubscriptionAddOn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BillingInvoiceLine_invoiceId_idx" ON "BillingInvoiceLine"("invoiceId");

-- CreateIndex
CREATE INDEX "BillingInvoiceLine_addOnId_idx" ON "BillingInvoiceLine"("addOnId");

-- CreateIndex
CREATE UNIQUE INDEX "AddOn_key_key" ON "AddOn"("key");

-- CreateIndex
CREATE INDEX "SubscriptionAddOn_businessId_idx" ON "SubscriptionAddOn"("businessId");

-- CreateIndex
CREATE INDEX "SubscriptionAddOn_addOnId_idx" ON "SubscriptionAddOn"("addOnId");

-- AddForeignKey
ALTER TABLE "BillingInvoiceLine" ADD CONSTRAINT "BillingInvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "BillingInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingInvoiceLine" ADD CONSTRAINT "BillingInvoiceLine_addOnId_fkey" FOREIGN KEY ("addOnId") REFERENCES "AddOn"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionAddOn" ADD CONSTRAINT "SubscriptionAddOn_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionAddOn" ADD CONSTRAINT "SubscriptionAddOn_addOnId_fkey" FOREIGN KEY ("addOnId") REFERENCES "AddOn"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
