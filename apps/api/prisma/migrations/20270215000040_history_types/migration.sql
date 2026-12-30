-- PostgreSQL requires a commit before using the new enum values.
ALTER TYPE message_content_type ADD VALUE IF NOT EXISTS 'event';
ALTER TYPE message_content_type ADD VALUE IF NOT EXISTS 'deal_event';
