-- E-mails in raw text, and a sender name and reply-to of each campaign.
-- What exists stays as it is: every template becomes HTML by the default, and
-- the copy a campaign took is still its one body. To undo it, delete the raw
-- text templates and the campaigns made with them first.
CREATE TYPE "email_format" AS ENUM ('HTML', 'TEXT');

ALTER TABLE "email_template"
    ADD COLUMN "format" "email_format" NOT NULL DEFAULT 'HTML',
    ADD COLUMN "text" TEXT,
    ALTER COLUMN "html" DROP NOT NULL;

-- A template has the body of its format, and only that one.
ALTER TABLE "email_template" ADD CONSTRAINT "email_template_body_chk" CHECK (
    ("format" = 'HTML' AND "html" IS NOT NULL AND "text" IS NULL)
    OR ("format" = 'TEXT' AND "text" IS NOT NULL AND "html" IS NULL)
);

ALTER TABLE "email_campaign"
    ADD COLUMN "text" TEXT,
    ADD COLUMN "from_name" TEXT,
    ADD COLUMN "reply_to" TEXT;

-- Out of DRAFT (but CANCELED) a campaign has its copy, now with either body;
-- none ever has both.
ALTER TABLE "email_campaign" DROP CONSTRAINT "email_campaign_copy_chk";
ALTER TABLE "email_campaign" ADD CONSTRAINT "email_campaign_copy_chk" CHECK (
    num_nonnulls("html", "text") <= 1
    AND (
        "status" IN ('DRAFT', 'CANCELED')
        OR ("subject" IS NOT NULL AND num_nonnulls("html", "text") = 1)
    )
);
