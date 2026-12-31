import { container } from "tsyringe";
import type { Request, Response } from "express";
import { BulkController } from "./bulk.controller";
const controller = new BulkController();
const auth = { accountId: "a", userId: "user" };
const body = {
  keys: ["CONTACTS"],
  action: "UPDATE",
  role: "USER",
  features: [],
  token: "token",
};
const req = {
  auth,
  params: { id: "id" },
  body,
  query: { search: "term" },
} as unknown as Request;
const res = {
  status: vi.fn().mockReturnThis(),
  json: vi.fn(),
  end: vi.fn(),
} as unknown as Response;
const execute = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(res.status).mockReturnValue(res);
  vi.spyOn(container, "resolve").mockReturnValue({ execute });
  execute.mockResolvedValue({ value: true });
});
afterEach(() => {
  vi.restoreAllMocks();
});
it("passes authenticated input and adapts the list response", async () => {
  await controller.list(req, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith(auth);
  expect(res.json).toHaveBeenCalledWith({ ok: true, data: { value: true } });
});
it("passes authenticated input and adapts the seen response", async () => {
  await controller.seen(req, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith(auth, "id");
  expect(res.status).toHaveBeenCalledWith(204);
  expect(res.end).toHaveBeenCalledOnce();
  expect(res.json).not.toHaveBeenCalled();
});

it("returns the server's decision for a cancellation", async () => {
  await controller.cancel(req, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith(auth, "id");
  expect(res.json).toHaveBeenCalledWith({ ok: true, data: { value: true } });
});
