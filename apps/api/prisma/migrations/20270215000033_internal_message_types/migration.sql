-- Commit the enum values before using them in predicates and constraints.
ALTER TYPE message_direction ADD VALUE IF NOT EXISTS 'INTERNAL';
ALTER TYPE message_content_type ADD VALUE IF NOT EXISTS 'note';
