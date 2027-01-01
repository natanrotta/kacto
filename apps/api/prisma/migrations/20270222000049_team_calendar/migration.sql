BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE EXTENSION IF NOT EXISTS btree_gist;
-- Opt-in via the versioned platform selection.
INSERT INTO feature (key) VALUES ('CALENDAR');
CREATE TABLE calendar_hours (
  account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE ON UPDATE CASCADE,
  scope text NOT NULL,
  hours jsonb NOT NULL,
  PRIMARY KEY(account_id,scope)
);
CREATE TABLE calendar_event (
  id text PRIMARY KEY,
  account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE ON UPDATE CASCADE,
  creator_id text,
  agent_id text,
  user_id text,
  title text NOT NULL,
  starts_at timestamptz(3) NOT NULL,
  ends_at timestamptz(3) NOT NULL,
  status text NOT NULL DEFAULT 'scheduled',
  contact_id text,
  deal_id text,
  version integer NOT NULL DEFAULT 1,
  invite_hash text,
  invite_email_hash text,
  mail_id text,
  created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp(3) NOT NULL,
  deleted_at timestamp(3),
  CHECK (num_nonnulls(creator_id,agent_id) = 1),
  CHECK (starts_at < ends_at AND ends_at - starts_at < interval '1 day'),
  CHECK (status IN ('scheduled','confirmed','completed','no_show','cancelled')),
  FOREIGN KEY(account_id,user_id) REFERENCES account_membership(account_id,user_id) ON DELETE NO ACTION ON UPDATE CASCADE,
  FOREIGN KEY(contact_id,account_id) REFERENCES contact(id,account_id) ON DELETE SET NULL (contact_id) ON UPDATE CASCADE,
  FOREIGN KEY(deal_id,account_id) REFERENCES deal(id,account_id) ON DELETE SET NULL (deal_id) ON UPDATE CASCADE,
  CONSTRAINT calendar_personal_overlap EXCLUDE USING gist
    (account_id WITH =,user_id WITH =,tstzrange(starts_at,ends_at,'[)') WITH &&)
    WHERE (user_id IS NOT NULL AND deleted_at IS NULL AND status <> 'cancelled')
);
CREATE INDEX calendar_event_account_id_starts_at_id_idx ON calendar_event(account_id,starts_at,id);
CREATE INDEX calendar_event_account_id_contact_id_starts_at_idx ON calendar_event(account_id,contact_id,starts_at);
CREATE UNIQUE INDEX calendar_event_invite_hash_key ON calendar_event(invite_hash);
CREATE UNIQUE INDEX calendar_event_mail_id_key ON calendar_event(mail_id);
ALTER TABLE mail_outbox DROP CONSTRAINT mail_outbox_kind_check,
 ADD CONSTRAINT mail_outbox_kind_check CHECK(kind IN ('verification','login','reset','invite','calendar')) NOT VALID;
COMMIT;

BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE mail_outbox VALIDATE CONSTRAINT mail_outbox_kind_check;
COMMIT;
