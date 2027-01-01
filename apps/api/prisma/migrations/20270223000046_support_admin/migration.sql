-- The internal admin panel: who may enter it, the PIN of its second factor,
-- and the order its waitlist is read in.
-- A short lock wait: behind a long transaction this gives up, not the API.
BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE "user" ADD COLUMN "is_support" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "support_login_pin" (
    "user_id" TEXT NOT NULL,
    "challenge_id" TEXT NOT NULL,
    "binding" TEXT NOT NULL,
    "pin_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_login_pin_pkey" PRIMARY KEY ("user_id")
);

CREATE UNIQUE INDEX "support_login_pin_challenge_id_key" ON "support_login_pin"("challenge_id");

CREATE INDEX "site_lead_created_at_id_idx" ON "site_lead"("created_at" DESC, "id" DESC);
COMMIT;
