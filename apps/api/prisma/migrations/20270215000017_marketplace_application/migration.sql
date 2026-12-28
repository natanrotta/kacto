-- What each account applied from the marketplace. The catalog itself is code.
-- A new table: nothing to backfill, and dropping it undoes this migration.
CREATE TABLE "marketplace_application" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "account_id" TEXT NOT NULL,
    "user_id" TEXT,
    "model_key" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "parts" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketplace_application_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "marketplace_application_account_id_model_key_request_id_key" ON "marketplace_application"("account_id", "model_key", "request_id");
CREATE INDEX "marketplace_application_account_id_model_key_created_at_idx" ON "marketplace_application"("account_id", "model_key", "created_at" DESC);
CREATE INDEX "marketplace_application_user_id_idx" ON "marketplace_application"("user_id");

ALTER TABLE "marketplace_application" ADD CONSTRAINT "marketplace_application_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "marketplace_application" ADD CONSTRAINT "marketplace_application_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
