import { KNOWLEDGE_MAX_BYTES } from "@pingo/shared-types";
import { mockLoggerProvider, mockJobQueue } from "@test/mocks";
import { NotFoundError } from "@shared/error";
import { file, key, mockFiles } from "../../test/files";
import {
  KnowledgeFilesUseCase,
  KNOWLEDGE_QUEUE,
} from "./knowledge-files.use-case";

function setup() {
  const jobs = mockJobQueue();
  const files = mockFiles();
  const logger = mockLoggerProvider();
  const useCase = new KnowledgeFilesUseCase(files, jobs, logger);
  return { files, jobs, logger, useCase };
}

describe("KnowledgeFilesUseCase", () => {
  it.each([
    ["pic.jpg", "image/jpeg", file.bytes],
    ["sheet.csv", "text/csv", file.bytes],
    ["sheet.xlsx", "application/octet-stream", file.bytes],
    ["fake.txt", "text/plain", Buffer.from([0x89, 0x50, 0x4e, 0x47])],
    ["fake.txt", "text/plain", Buffer.from("<svg></svg>")],
    ["fake.docx", "application/octet-stream", Buffer.from("PK")],
    ["fake.doc", "application/msword", Buffer.from("d0cf11e0a1b11ae1", "hex")],
    ["file.pdf", "image/png", Buffer.from("%PDF-")],
    ["fake.pdf", "application/pdf", file.bytes],
    ["empty.txt", "text/plain", Buffer.from(" \n")],
  ])("rejects %s before saving", async (name, mime, bytes) => {
    const { useCase, files } = setup();
    await expect(
      useCase.save(key.accountId, { name, mime, bytes }),
    ).rejects.toMatchObject({ code: "FILE_INVALID_TYPE" });
    expect(files.save).not.toHaveBeenCalled();
  });

  it("bounds the original", async () => {
    const { useCase } = setup();
    await expect(
      useCase.save(key.accountId, {
        ...file,
        bytes: Buffer.alloc(KNOWLEDGE_MAX_BYTES + 1),
      }),
    ).rejects.toMatchObject({ code: "FILE_TOO_LARGE" });
  });

  it("sends ids only and recovers a missed enqueue", async () => {
    const { files, jobs, useCase } = setup();
    files.save.mockResolvedValue({ id: key.id, status: "pending" });
    jobs.enqueue.mockRejectedValueOnce(new Error("offline"));
    await useCase.save(key.accountId, { ...file, name: "faq.MD" });
    files.pendingInternal.mockResolvedValue([key]);
    await useCase.recover();
    expect(jobs.enqueue).toHaveBeenCalledTimes(2);
    expect(jobs.enqueue).toHaveBeenLastCalledWith(KNOWLEDGE_QUEUE, key, {
      key: key.id,
    });
  });

  it("does not enqueue an unchanged ready replacement", async () => {
    const { files, jobs, useCase } = setup();
    files.save.mockResolvedValue({ id: key.id, status: "ready" });
    await useCase.save(key.accountId, file, key.id);
    expect(jobs.enqueue).not.toHaveBeenCalled();
  });

  it("returns not found on foreign ids for every action", async () => {
    const { useCase, jobs } = setup();
    await expect(useCase.save(key.accountId, file, key.id)).rejects.toThrow(
      NotFoundError,
    );
    await expect(useCase.remove(key)).rejects.toThrow(NotFoundError);
    await expect(useCase.download(key)).rejects.toThrow(NotFoundError);
    await expect(useCase.retry(key)).rejects.toThrow(NotFoundError);
    expect(jobs.enqueue).not.toHaveBeenCalled();
  });
});

it("looks up only the current question in the account, without a model or history", async () => {
  const { useCase, files, jobs } = setup();
  files.search.mockResolvedValue([]);
  await useCase.search("account", "first");
  expect(await useCase.search("account", "second")).toEqual({ references: [] });
  expect(files.search.mock.calls).toEqual([
    ["account", "first"],
    ["account", "second"],
  ]);
  expect(jobs.enqueue).not.toHaveBeenCalled();
});
