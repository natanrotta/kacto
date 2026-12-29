import type {
  KnowledgeFile,
  KnowledgeFailure,
  KnowledgePage,
  KnowledgeReference,
} from "@kacto/shared-types";

export interface FileKey {
  accountId: string;
  id: string;
}
export interface Original {
  name: string;
  bytes: Buffer;
}
export interface FileClaim extends FileKey, Original {
  revision: number;
  attempts: number;
}
export interface EmbeddedChunk {
  content: string;
  vector: number[] | null;
}
export interface IKnowledgeRepository {
  list(
    accountId: string,
    page: number,
    search?: string,
    limit?: number,
  ): Promise<KnowledgePage>;
  hasVectors(accountId: string, model: string): Promise<boolean>;
  hybrid(
    accountId: string,
    query: string,
    model: string,
    vector: number[],
  ): Promise<KnowledgeReference[]>;
  search(accountId: string, query: string): Promise<KnowledgeReference[]>;
  read(key: FileKey): Promise<Original | null>;
  save(
    accountId: string,
    file: Original,
    id?: string,
  ): Promise<KnowledgeFile | null>;
  remove(key: FileKey): Promise<boolean>;
  retry(key: FileKey): Promise<boolean>;
  pendingInternal(): Promise<FileKey[]>;
  claim(key: FileKey): Promise<FileClaim | null>;
  renew(claim: FileClaim): Promise<boolean>;
  fail(claim: FileClaim, failure: KnowledgeFailure): Promise<void>;
  publish(
    claim: FileClaim,
    chunks: EmbeddedChunk[],
    model: string | null,
  ): Promise<void>;
}

export interface IAiUsageRepository {
  record(accountId: string, model: string, tokens: number): Promise<void>;
}
