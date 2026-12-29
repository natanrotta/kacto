import type { IKnowledgeRepository } from "../domain/repository/knowledge-repository.interface";

export const key = { accountId: "account", id: "file" };
export const file = {
  name: "FAQ.txt",
  bytes: Buffer.from("Informações"),
  mime: "text/plain",
};
export function mockFiles() {
  return {
    list: vi.fn(),
    search: vi.fn(),
    hasVectors: vi.fn(),
    hybrid: vi.fn(),
    read: vi.fn(),
    save: vi.fn(),
    remove: vi.fn(),
    retry: vi.fn(),
    claim: vi.fn(),
    renew: vi.fn().mockResolvedValue(true),
    pendingInternal: vi.fn(),
    fail: vi.fn(),
    publish: vi.fn(),
  } satisfies IKnowledgeRepository;
}
