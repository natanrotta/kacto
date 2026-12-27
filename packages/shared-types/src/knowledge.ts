export const KNOWLEDGE_MAX_BYTES = 10 * 1024 * 1024;
export const KNOWLEDGE_FORMATS = {
  txt: "text/plain",
  md: "text/markdown",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;
export type KnowledgeFormat = keyof typeof KNOWLEDGE_FORMATS;
export type KnowledgeFailure = "unreadable" | "tooLong" | "embedding";
export interface KnowledgeFile {
  id: string;
  name: string;
  size: number;
  status: "pending" | "processing" | "ready" | "text_only" | "failed";
  failure: KnowledgeFailure | null;
  chunks: number;
  updatedAt: string;
}

export interface KnowledgePage {
  data: KnowledgeFile[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface KnowledgeReference {
  fileId: string;
  name: string;
  passage: number;
  excerpt: string;
}

export interface KnowledgeResult {
  references: KnowledgeReference[];
}
