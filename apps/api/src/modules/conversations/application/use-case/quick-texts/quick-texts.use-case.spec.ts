import { QuickTextsUseCase } from "./quick-texts.use-case";

const input = { title: "Olá", shortcut: "saudação", body: "Bom dia!" };
describe("Quick texts", () => {
  it("binds every write and the search cursor to the active account", async () => {
    const row = {
      ...input,
      id: "one",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-02-01T00:00:00Z",
    };
    const repo = {
      list: vi.fn().mockResolvedValue([row, { ...row, id: "two" }]),
      save: vi.fn(),
      remove: vi.fn(),
    };
    const texts = new QuickTextsUseCase(repo);
    const first = await texts.list("account", { search: "ola", limit: 1 });
    expect(first.items).toEqual([row]);
    const page = { search: "ola", limit: 1, cursor: first.meta.nextCursor! };
    await texts.list("account", page);
    expect(repo.list).toHaveBeenLastCalledWith("account", "ola", {
      take: 2,
      before: { id: row.id, at: new Date(row.updatedAt) },
    });
    await expect(texts.list("other", page)).rejects.toThrow();
    await expect(
      texts.list("account", { ...page, search: "other" }),
    ).rejects.toThrow();
    await texts.save("account", input, "one");
    await texts.remove("account", "one");
    expect(repo.save).toHaveBeenCalledWith("account", input, "one");
    expect(repo.remove).toHaveBeenCalledWith("account", "one");
  });
});
