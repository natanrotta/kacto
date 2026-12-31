CREATE INDEX CONCURRENTLY contact_avatar_reference ON contact(avatar_key) WHERE avatar_key IS NOT NULL;
