-- Audit triggers for the add-on billing tables (see prisma/audit.sql)
SELECT audit_attach('AddOn');
SELECT audit_attach('SubscriptionAddOn');
SELECT audit_attach('BillingInvoiceLine', '', '', false);
