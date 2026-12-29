import { ChatNotesUseCase } from "./chat-notes.use-case";

describe("Chat notes", () => {
  it("scopes the internal message and author to the selected chat", async () => {
    const repo = { save: vi.fn(), remove: vi.fn() };
    const sut = new ChatNotesUseCase(repo);
    const scope = { accountId: "a", chatId: "one" };
    await sut.save(scope, "user", "edit", "n1");
    await sut.remove(scope, "n1");
    expect(repo.save).toHaveBeenCalledWith(scope, "user", "edit", "n1");
    expect(repo.remove).toHaveBeenCalledWith(scope, "n1");
  });
});
