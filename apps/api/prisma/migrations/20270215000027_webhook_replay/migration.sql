BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE TABLE "webhook_delivery_replay" (
    "delivery_id" TEXT NOT NULL,
    "cycle" INTEGER NOT NULL CHECK ("cycle" >= 2),
    "account_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "webhook_delivery_replay_pkey" PRIMARY KEY ("delivery_id", "cycle"),
    CONSTRAINT "webhook_delivery_replay_delivery_id_fkey" FOREIGN KEY ("delivery_id")
      REFERENCES "webhook_delivery"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "webhook_delivery_replay_account_id_requested_at_idx"
  ON "webhook_delivery_replay"("account_id", "requested_at");
COMMIT;
