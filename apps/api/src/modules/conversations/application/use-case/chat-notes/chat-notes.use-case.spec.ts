import { ChatNotesUseCase } from "./chat-notes.use-case";

describe("Chat notes", () => {
  it("scopes cursor and mutations to a single account and chat", async () => {
    const note = {
      id: "n1",
      createdAt: "2026-01-01T12:00:00Z",
      body: "internal",
      chatId: "one",
      authorName: "Anna",
    };
    const repo = {
      list: vi.fn().mockResolvedValue([note, { ...note, id: "n2" }]),
      save: vi.fn(),
      remove: vi.fn(),
    };
    const sut = new ChatNotesUseCase(repo);
    const scope = { accountId: "a", chatId: "one" };
    const first = await sut.list(scope, { limit: 1 });
    expect(first.items).toEqual([note]);
    const page = { cursor: first.meta.nextCursor! };
    await expect(sut.list({ ...scope, chatId: "two" }, page)).rejects.toThrow();
    await expect(
      sut.list({ ...scope, accountId: "b" }, page),
    ).rejects.toThrow();
    await sut.save(scope, "user", "edit", "n1");
    await sut.remove(scope, "n1");
    expect(repo.save).toHaveBeenCalledWith(scope, "user", "edit", "n1");
    expect(repo.remove).toHaveBeenCalledWith(scope, "n1");
  });
});
