-- AlterEnum
ALTER TYPE "knowledge_status" ADD VALUE 'text_only';

-- AlterTable
ALTER TABLE "document_chunk" ALTER COLUMN "model" DROP NOT NULL,
ALTER COLUMN "embedding" DROP NOT NULL;

-- AlterTable
ALTER TABLE "knowledge_file" ADD COLUMN     "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "knowledge_file_account_id_created_at_id_idx" ON "knowledge_file"("account_id", "created_at", "id");

-- Text-only passages are searchable without an external model.
ALTER TABLE document_chunk ADD CONSTRAINT chunk_model_and_embedding
  CHECK ((model IS NULL) = (embedding IS NULL));
CREATE INDEX document_chunk_text_idx ON document_chunk
  USING gin (to_tsvector('portuguese', content));
