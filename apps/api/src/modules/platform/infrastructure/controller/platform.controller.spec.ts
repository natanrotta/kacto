import { container } from "tsyringe";
import type { Request, Response } from "express";
import { PlatformController } from "./platform.controller";
const controller = new PlatformController();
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
it("passes authenticated input and adapts the preview response", async () => {
  await controller.preview(req, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith("user", "id", body.keys);
  expect(res.json).toHaveBeenCalledWith({ ok: true, data: { value: true } });
});
it("passes authenticated input and adapts the commit response", async () => {
  await controller.commit(req, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith(
    "user",
    "id",
    body.keys,
    body,
  );
  expect(res.json).toHaveBeenCalledWith({ ok: true, data: { value: true } });
});
