-- Who of a group wrote a message. sender_jid is the address it arrived by, which
-- a quote and a read receipt need, and one member can have two of them.
ALTER TABLE message ADD COLUMN member_jid text, ADD COLUMN member_phone text;
