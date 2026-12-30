import { SectorsUseCase } from "./sectors.use-case";
describe("SectorsUseCase", () => {
  it("bounds the page and scopes the cursor to this account and search", async () => {
    const row = {
      id: "d3b28f34-b6b3-48ce-b401-c48b95a13f56",
      createdAt: new Date().toISOString(),
    };
    const list = vi.fn().mockResolvedValue([row, row]);
    const sut = new SectorsUseCase({
      list,
      save: vi.fn(),
      remove: vi.fn(),
      assign: vi.fn(),
    });
    const page = await sut.list("one", { limit: 1, search: "abc" });
    expect(page.items).toEqual([row]);
    expect(list).toHaveBeenCalledWith(
      "one",
      "abc",
      { take: 2 },
      false,
      undefined,
    );
    const cursor = page.meta.nextCursor!;
    await expect(
      sut.list("two", { limit: 1, search: "abc", cursor }),
    ).rejects.toThrow();
    await expect(
      sut.list("one", { limit: 1, search: "other", cursor }),
    ).rejects.toThrow();
    expect(list).toHaveBeenCalledTimes(1);
  });
});
