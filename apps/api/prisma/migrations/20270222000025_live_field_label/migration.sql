-- Before rollout, resolve duplicates explicitly with the account owner.
CREATE UNIQUE INDEX CONCURRENTLY custom_field_live_label_key ON custom_field(account_id,template_id,lower(label)) WHERE deleted_at IS NULL;
