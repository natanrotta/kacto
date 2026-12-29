-- The @ of a person on the official WhatsApp. Alone: a new enum value cannot
-- be used in the transaction that adds it.
ALTER TYPE messaging_identifier_type ADD VALUE 'WA_USERNAME';
