-- First submission wins, including when the browser retries concurrently.
CREATE TABLE "site_lead" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(16) NOT NULL,
    "source" VARCHAR(16) NOT NULL,
    "utm" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_lead_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "site_lead_email_lower_chk" CHECK ("email" = lower("email"))
);

CREATE UNIQUE INDEX "site_lead_email_key" ON "site_lead"("email");
