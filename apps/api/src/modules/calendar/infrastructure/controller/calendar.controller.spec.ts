import { container } from "tsyringe";
import type { Request, Response } from "express";
import { CalendarController } from "./calendar.controller";
import { CalendarUseCase } from "../../application/use-case/calendar.use-case";
describe("CalendarController", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it("deletes the requested version under the current account", async () => {
    const remove = vi.fn().mockResolvedValue({ id: "e" });
    vi.spyOn(container, "resolve").mockReturnValue({ remove });
    const json = vi.fn();
    await new CalendarController().remove(
      {
        params: { id: "e" },
        body: { version: 2 },
        auth: { userId: "u", accountId: "a" },
      } as unknown as Request,
      { json } as unknown as Response,
    );
    expect(remove).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u", accountId: "a" }),
      "e",
      2,
    );
    expect(json).toHaveBeenCalledWith({ ok: true, data: { id: "e" } });
  });
  it.each([
    ["ADMIN", "event-id", 200],
    ["USER", undefined, 201],
  ] as const)("uses the active seat for %s", async (role, id, status) => {
    const save = vi.fn().mockResolvedValue({ event: { id } });
    vi.spyOn(container, "resolve").mockReturnValue({ save });
    const req = {
      params: { id },
      body: { title: "Demo" },
      auth: {
        accountId: "account",
        userId: "user",
        language: "es",
        active: { role, features: ["CONTACTS"] },
      },
    } as unknown as Request;
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;
    await new CalendarController().save(req, res);
    expect(container.resolve).toHaveBeenCalledWith(CalendarUseCase);
    expect(save).toHaveBeenCalledWith(
      {
        accountId: "account",
        userId: "user",
        admin: role === "ADMIN",
        contacts: true,
        pipeline: false,
      },
      req.body,
      id,
      "es",
    );
    expect(res.status).toHaveBeenCalledWith(status);
    expect(res.json).toHaveBeenCalledWith({
      ok: true,
      data: { event: { id } },
    });
  });
  it("handles public confirmation without a session or event details", async () => {
    const confirm = vi.fn().mockResolvedValue({ confirmed: true });
    vi.spyOn(container, "resolve").mockReturnValue({ confirm });
    const json = vi.fn();
    await new CalendarController().confirm(
      { body: { token: "abc" } } as Request,
      { json } as unknown as Response,
    );
    expect(confirm).toHaveBeenCalledWith("abc");
    expect(json).toHaveBeenCalledWith({ ok: true, data: { confirmed: true } });
  });
});
