CREATE TABLE crm_purge_pilot(account_id text PRIMARY KEY REFERENCES account(id) ON DELETE CASCADE);
