CREATE INDEX CONCURRENTLY device_avatar_reference ON device(avatar_key) WHERE avatar_key IS NOT NULL;
