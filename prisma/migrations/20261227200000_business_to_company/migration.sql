-- The entity "Business" is now called "Company". Only names change: every row stays as it is.

-- 1. The table, its columns and the access scope
ALTER TABLE "Business" RENAME TO "Company";
ALTER TABLE "Company" RENAME COLUMN "publicBusinessId" TO "publicCompanyId";
ALTER TABLE "Shop" RENAME COLUMN "businessId" TO "companyId";
ALTER TABLE "AccessRole" RENAME COLUMN "businessId" TO "companyId";
ALTER TABLE "AccessAssignment" RENAME COLUMN "businessId" TO "companyId";
ALTER TABLE "AccessInvite" RENAME COLUMN "businessId" TO "companyId";
ALTER TABLE "Subscription" RENAME COLUMN "businessId" TO "companyId";
ALTER TABLE "SubscriptionAddOn" RENAME COLUMN "businessId" TO "companyId";
ALTER TABLE "BillingInvoice" RENAME COLUMN "businessId" TO "companyId";
ALTER TABLE "Order" RENAME COLUMN "buyerBusinessId" TO "buyerCompanyId";
ALTER TYPE "AccessScope" RENAME VALUE 'BUSINESS' TO 'COMPANY';

-- 2. Constraints and indexes carry the names of what they are on
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT conrelid::regclass::text AS tbl, conname FROM pg_constraint
           WHERE connamespace = 'public'::regnamespace AND conname LIKE '%usiness%'
  LOOP
    EXECUTE format('ALTER TABLE %s RENAME CONSTRAINT %I TO %I', r.tbl, r.conname, replace(replace(r.conname, 'Business', 'Company'), 'business', 'company'));
  END LOOP;
  FOR r IN SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE '%usiness%'
  LOOP
    EXECUTE format('ALTER INDEX %I RENAME TO %I', r.indexname, replace(replace(r.indexname, 'Business', 'Company'), 'business', 'company'));
  END LOOP;
END $$;

-- 3. Names kept inside the rows: permission keys, the default roles, links and the history's labels
UPDATE "AccessRole" SET permissions = ARRAY(SELECT regexp_replace(p, '^business\.', 'company.') FROM unnest(permissions) WITH ORDINALITY AS u(p, n) ORDER BY n)
WHERE EXISTS (SELECT 1 FROM unnest(permissions) AS p WHERE p LIKE 'business.%');

UPDATE "AccessRole" SET name = 'Company owner' WHERE name = 'Business owner';
UPDATE "AccessRole" SET name = 'Company accountant' WHERE name = 'Business accountant';
UPDATE "AccessRole" SET description = replace(description, 'business', 'company')
WHERE scope::text = 'COMPANY' AND name IN ('Company owner', 'Company accountant', 'HR', 'Operations') AND description LIKE '%business%';

UPDATE "Notification" SET href = regexp_replace(regexp_replace(href, '^/businesses(?=/|$)', '/companies'), '^/business(?=/|$)', '/company')
WHERE href LIKE '/business%';

-- The plans page translates a plan's text only while it matches the one in the code (lib/plans/plans.ts)
UPDATE "Plan" SET description = 'For a company that is starting out.' WHERE key = 'FREE' AND description = 'For a business that is starting out.';
UPDATE "Plan" SET description = 'More room for a growing company, with full reports.' WHERE key = 'PRO' AND description = 'More room for a growing business, with full reports.';

-- The history is append-only; this is the one place that relabels it, so old lines keep showing under the company
SELECT set_config('app.audit_maintenance', 'on', true);
UPDATE "ActivityLog" SET "entityType" = 'Company' WHERE "entityType" = 'Business';
SELECT set_config('app.audit_maintenance', 'off', true);
