-- The phone of a LID, as WhatsApp told a number of the account. whatsmeow keeps
-- one map for every account of the server: a phone that WhatsApp hides from one
-- account must not come from what another one was told.
CREATE TABLE account_lid_phone (
  account_id text NOT NULL,
  lid text NOT NULL,
  phone text NOT NULL,
  updated_at timestamp(3) without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT account_lid_phone_pkey PRIMARY KEY (account_id, lid),
  CONSTRAINT account_lid_phone_account_id_fkey FOREIGN KEY (account_id) REFERENCES account(id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX account_lid_phone_account_id_phone_idx ON account_lid_phone (account_id, phone);
