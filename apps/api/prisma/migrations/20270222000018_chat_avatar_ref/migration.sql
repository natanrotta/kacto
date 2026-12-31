CREATE INDEX CONCURRENTLY chat_avatar_reference ON chat(avatar_key) WHERE avatar_key IS NOT NULL;
