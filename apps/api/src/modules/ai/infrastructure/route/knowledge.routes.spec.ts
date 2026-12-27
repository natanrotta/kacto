import { Readable } from "node:stream";
import type { Request, Response } from "express";
import { KNOWLEDGE_MAX_BYTES } from "@pingo/shared-types";
import { ForbiddenError, ValidationError } from "@shared/error";
import { knowledgeRoutes } from "./knowledge.routes";

const search = vi.fn().mockResolvedValue({ references: [] });
const save = vi.fn().mockResolvedValue({ status: "pending" });
vi.mock("tsyringe", async (original) => ({
  ...(await original<object>()),
  container: { resolve: () => ({ search, save }) },
}));

function run(role: string, url: string, body: object, bytes?: number) {
  const content = bytes
    ? Buffer.concat([
        Buffer.from(
          '--boundary\r\nContent-Disposition: form-data; name="file"; filename="faq.txt"\r\nContent-Type: text/plain\r\n\r\n',
        ),
        Buffer.alloc(bytes, 65),
        Buffer.from("\r\n--boundary--\r\n"),
      ])
    : null;
  const req = Object.assign(Readable.from(content ? [content] : []), {
    auth: { accountId: "own", active: { role } },
    method: "POST",
    url,
    body,
    headers: content
      ? {
          "content-type": "multipart/form-data; boundary=boundary",
          "content-length": String(content.length),
        }
      : {},
  }) as unknown as Request;
  return new Promise<unknown>((resolve) => {
    const res = {
      status: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      json: resolve,
    } as unknown as Response;
    knowledgeRoutes(req, res, resolve);
  });
}

it("lets a member search the active account, without granting file management", async () => {
  expect(await run("USER", "/search", { query: "  preço " })).toMatchObject({
    ok: true,
  });
  expect(search).toHaveBeenCalledWith("own", "preço");
  expect(await run("USER", "/", {})).toBeInstanceOf(ForbiddenError);
  expect(
    await run("USER", "/search", { query: "x", accountId: "another" }),
  ).toBeInstanceOf(ValidationError);
  expect(await run("USER", "/search", { query: " " })).toBeInstanceOf(
    ValidationError,
  );
});

it("accepts exactly 10 MiB and rejects even one byte above", async () => {
  expect(await run("ADMIN", "/", {}, KNOWLEDGE_MAX_BYTES)).toMatchObject({
    ok: true,
  });
  expect(await run("ADMIN", "/", {}, KNOWLEDGE_MAX_BYTES + 1)).toMatchObject({
    code: "FILE_TOO_LARGE",
  });
});
