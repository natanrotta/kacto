-- Accounts without a row keep the original brand. Keep image data out of session reads.
CREATE TABLE "account_branding" (
    "account_id" TEXT NOT NULL,
    "display_name" TEXT,
    "theme" TEXT NOT NULL DEFAULT 'default',
    "logo" TEXT,
    CONSTRAINT "account_branding_pkey" PRIMARY KEY ("account_id"),
    CONSTRAINT "account_branding_account_id_fkey" FOREIGN KEY ("account_id")
        REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
