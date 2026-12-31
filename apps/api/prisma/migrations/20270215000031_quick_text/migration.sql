CREATE TABLE "quick_text" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "account_id" TEXT NOT NULL REFERENCES "account"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "title" TEXT NOT NULL,
  "shortcut" TEXT NOT NULL,
  "shortcut_key" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "search_text" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "quick_text_account_id_shortcut_key_key" ON "quick_text"("account_id", "shortcut_key");
CREATE INDEX "quick_text_account_id_updated_at_id_idx" ON "quick_text"("account_id", "updated_at", "id");
CREATE INDEX "scheduled_message_account_open_idx" ON "scheduled_message"("account_id", "scheduled_at", "id")
  WHERE "status" IN ('SCHEDULED', 'FAILED');
