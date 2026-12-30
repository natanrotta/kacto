ALTER TABLE "pipeline" ADD COLUMN "card_fields" TEXT[] NOT NULL
  DEFAULT ARRAY['contactLine', 'contactTags', 'dealTags', 'value', 'assignee', 'age']::TEXT[];
