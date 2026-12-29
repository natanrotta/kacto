CREATE TABLE "mail_outbox" (
    "id" TEXT PRIMARY KEY,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('verification','login','reset','invite')),
    "resource_id" TEXT NOT NULL,
    "payload" TEXT,
    "state" TEXT NOT NULL DEFAULT 'pending' CHECK ("state" IN ('pending','sending','sent','cancelled','failed','uncertain')),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "receipt" TEXT,
    "next_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3)
);
CREATE INDEX "mail_outbox_state_next_at_id_idx" ON "mail_outbox" ("state","next_at","id");
CREATE INDEX "mail_outbox_finished_at_idx" ON "mail_outbox" ("finished_at");
