import type { Request, Response } from "express";
import { KnowledgeController } from "./knowledge.controller";

const files = {
  save: vi.fn(),
  remove: vi.fn(),
  list: vi.fn(),
  download: vi.fn(),
  retry: vi.fn(),
};
vi.mock("tsyringe", async (original) => ({
  ...(await original<object>()),
  container: { resolve: () => files },
}));

describe("KnowledgeController", () => {
  const controller = new KnowledgeController();
  const req = {
    auth: { accountId: "own" },
    params: { id: "file" },
    query: {},
    body: { accountId: "foreign" },
  } as unknown as Request;
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
    send: vi.fn(),
    set: vi.fn().mockReturnThis(),
    attachment: vi.fn().mockReturnThis(),
    type: vi.fn().mockReturnThis(),
  } as unknown as Response;
  it("requires a file", async () => {
    await expect(controller.save(req, res)).rejects.toMatchObject({
      code: "FILE_REQUIRED",
    });
  });
  it("uses session ownership for replacement and decodes the original name", async () => {
    const buffer = Buffer.from("Hello");
    const name = "Preço.txt";
    await controller.save(
      {
        ...req,
        file: {
          originalname: Buffer.from(name).toString("latin1"),
          buffer,
          mimetype: "text/plain",
        },
      } as Request,
      res,
    );
    expect(files.save).toHaveBeenCalledWith(
      "own",
      { bytes: buffer, name, mime: "text/plain" },
      "file",
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });
  it("scopes list, download, delete and retry to the active account", async () => {
    files.download.mockResolvedValue({
      name: "a.txt",
      bytes: Buffer.from("hello"),
    });
    await controller.list(req, res);
    await controller.download(req, res);
    await controller.remove(req, res);
    await controller.retry(req, res);
    expect(files.list).toHaveBeenCalledWith("own", 1, undefined, 20);
    await controller.list(
      Object.assign({}, req, { query: { page: "2", search: "Guia" } }),
      res,
    );
    expect(files.list).toHaveBeenCalledWith("own", 2, "Guia", 20);
    for (const call of [files.download, files.remove, files.retry])
      expect(call).toHaveBeenCalledWith({ accountId: "own", id: "file" });
    expect(res.set).toHaveBeenCalledWith("Cache-Control", "private, no-store");
  });
});
