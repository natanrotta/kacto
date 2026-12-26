-- Keep existing rows and their historical ordering without rewriting the table.
BEGIN;
CREATE SEQUENCE "bulk_operation_ordinal_seq" AS BIGINT;
ALTER TABLE "bulk_operation" ADD COLUMN "ordinal" BIGINT;
ALTER TABLE "bulk_operation" ALTER COLUMN "ordinal" SET DEFAULT nextval('bulk_operation_ordinal_seq'::regclass);
ALTER SEQUENCE "bulk_operation_ordinal_seq" OWNED BY "bulk_operation"."ordinal";
COMMIT;
