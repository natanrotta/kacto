import type { Request, Response } from "express";
import { ChatNoteController } from "./chat-note.controller";
const notes = { list: vi.fn(), save: vi.fn(), remove: vi.fn() };
vi.mock("tsyringe", async (original) => ({
  ...(await original<typeof import("tsyringe")>()),
  container: { resolve: () => notes },
}));
describe("ChatNoteController", () => {
  it("uses the session and URL for the author and destination", async () => {
    const controller = new ChatNoteController();
    const req = {
      auth: { accountId: "a", userId: "u" },
      params: { id: "c" },
      query: { limit: 5 },
      body: { body: "private" },
    } as unknown as Request;
    const res = {
      json: vi.fn(),
      status: vi.fn().mockReturnThis(),
      send: vi.fn(),
    } as unknown as Response;
    const scope = { accountId: "a", chatId: "c" };
    await controller.list(req, res);
    expect(notes.list).toHaveBeenCalledWith(scope, req.query);
    await controller.save(req, res);
    expect(notes.save).toHaveBeenCalledWith(scope, "u", "private", undefined);
    expect(res.status).toHaveBeenCalledWith(201);
    req.params["noteId"] = "n";
    await controller.save(req, res);
    expect(notes.save).toHaveBeenCalledWith(scope, "u", "private", "n");
    expect(res.status).toHaveBeenCalledWith(200);
    await controller.remove(req, res);
    expect(notes.remove).toHaveBeenCalledWith(scope, "n");
    expect(res.status).toHaveBeenCalledWith(204);
  });
});
