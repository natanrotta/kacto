-- Existing applications stay active. Their created records are independent.
ALTER TABLE "marketplace_application" ADD COLUMN "uninstalled_at" TIMESTAMP(3);
