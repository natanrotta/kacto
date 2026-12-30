import { container } from "tsyringe";
import type { Request, Response } from "express";
import { TeamController } from "./team.controller";
const controller = new TeamController();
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
  expect(execute).toHaveBeenCalledExactlyOnceWith("user", "token");
  expect(res.json).toHaveBeenCalledWith({ ok: true, data: { value: true } });
});
it("passes authenticated input and adapts the accept response", async () => {
  await controller.accept(req, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith("user", "token");
  expect(res.json).toHaveBeenCalledWith({ ok: true, data: { value: true } });
});
it("passes authenticated input and adapts the list response", async () => {
  await controller.list(req, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith(auth, { search: "term" });
  expect(res.json).toHaveBeenCalledWith({ ok: true, data: { value: true } });
});
it("passes authenticated input and adapts the invite response", async () => {
  await controller.invite(req, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith(auth, body);
  expect(res.status).toHaveBeenCalledWith(204);
  expect(res.end).toHaveBeenCalledOnce();
  expect(res.json).not.toHaveBeenCalled();
});
it("passes authenticated input and adapts the revoke response", async () => {
  await controller.revoke(req, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith(auth, "id");
  expect(res.status).toHaveBeenCalledWith(204);
  expect(res.end).toHaveBeenCalledOnce();
  expect(res.json).not.toHaveBeenCalled();
});
it("passes authenticated input and adapts the change response", async () => {
  await controller.change(req, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith(
    auth,
    "id",
    "UPDATE",
    "USER",
    [],
  );
  expect(res.status).toHaveBeenCalledWith(204);
  expect(res.end).toHaveBeenCalledOnce();
  expect(res.json).not.toHaveBeenCalled();
});

it("reads a team search from the POST body only", async () => {
  const body = { search: "Example" };
  await controller.list({ ...req, method: "POST", body } as Request, res);
  expect(execute).toHaveBeenCalledExactlyOnceWith(auth, body);
});
