CREATE TABLE sector (
  id TEXT PRIMARY KEY DEFAULT (gen_random_uuid())::text,
  account_id TEXT NOT NULL REFERENCES account(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  icon TEXT NOT NULL,
  color tag_color NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (account_id, id),
  UNIQUE (account_id, name_key)
);
CREATE INDEX sector_account_id_created_at_id_idx ON sector(account_id, created_at, id);

CREATE TABLE sector_member (
  account_id TEXT NOT NULL,
  sector_id TEXT NOT NULL,
  membership_id TEXT NOT NULL,
  PRIMARY KEY (account_id, sector_id, membership_id),
  FOREIGN KEY (account_id, sector_id) REFERENCES sector(account_id, id) ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY (account_id, membership_id) REFERENCES account_membership(account_id,id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX sector_member_account_id_membership_id_idx ON sector_member(account_id, membership_id);

ALTER TABLE chat ADD COLUMN sector_id TEXT,
  ADD FOREIGN KEY (account_id, sector_id) REFERENCES sector(account_id,id) ON DELETE NO ACTION ON UPDATE CASCADE;
CREATE INDEX chat_account_id_sector_id_last_message_at_id_idx ON chat(account_id,sector_id,last_message_at,id);
