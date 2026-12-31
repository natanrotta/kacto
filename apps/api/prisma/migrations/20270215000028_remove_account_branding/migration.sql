-- Retire per-account artwork and accent overrides. Account records and user
-- preferences are independent. The foreign key points from this table to account.
DROP TABLE "account_branding";
