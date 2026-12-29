import { InMemoryTagsRepository } from "@modules/contacts/test/in-memory-tags.repository";
import { ListTagPageUseCase } from "./list-tag-page.use-case";

describe("ListTagPageUseCase", () => {
  const setup = () => {
    const tags = new InMemoryTagsRepository();
    for (const label of ["Lead", "Cliente", "VIP", "Lead frio"]) {
      tags.seed({ label });
    }
    tags.seed({ accountId: "b", label: "Outra" });
    tags.countOf = () => 3;
    return { sut: new ListTagPageUseCase(tags) };
  };

  it("drops counts even on the legacy picker for an editor without TAGS", async () => {
    const { sut } = setup();
    const page = await sut.execute({
      accountId: "a",
      reader: { features: [], tagOptions: true },
      limit: 1,
      includeCount: true,
    });
    expect(page.tags[0]).not.toHaveProperty("contactCount");
  });
  it("pages the account's tags by label, with their contact counts", async () => {
    const { sut } = setup();
    const first = await sut.execute({ accountId: "a", limit: 3 });
    expect(first.tags.map((tag) => tag.label)).toEqual([
      "Cliente",
      "Lead",
      "Lead frio",
    ]);
    expect(first.tags[0]).toMatchObject({ color: "blue", contactCount: 3 });
    const second = await sut.execute({
      accountId: "a",
      limit: 3,
      cursor: first.nextCursor!,
    });
    expect(second.tags.map((tag) => tag.label)).toEqual(["VIP"]);
    expect(second.nextCursor).toBeNull();
  });

  it("finds a piece of the label, any case", async () => {
    const { sut } = setup();
    const page = await sut.execute({
      accountId: "a",
      search: "LEAD",
      limit: 20,
    });
    expect(page.tags.map((tag) => tag.label)).toEqual(["Lead", "Lead frio"]);
  });

  it("refuses a cursor it did not make", async () => {
    const { sut } = setup();
    await expect(
      sut.execute({ accountId: "a", cursor: "x!", limit: 20 }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

it.each([0, 1, 19, 20, 21, 40, 41])(
  "visits %i rows once with pages of 20",
  async (count) => {
    const tags = new InMemoryTagsRepository();
    const sut = new ListTagPageUseCase(tags);
    const labels = Array.from({ length: count }, (_, i) =>
      String(i).padStart(3, "0"),
    );
    for (const label of labels) tags.seed({ label });
    const actual: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await sut.execute({ accountId: "a", cursor, limit: 20 });
      actual.push(...page.tags.map((item) => item.label));
      expect(page.tags.length).toBeLessThanOrEqual(20);
      expect(actual.length).toBeLessThanOrEqual(count);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(actual).toEqual(labels);
  },
);
it("refuses changed filters and tenants before reading the next page", async () => {
  const tags = new InMemoryTagsRepository();
  for (const label of ["a", "b"]) tags.seed({ label });
  const sut = new ListTagPageUseCase(tags);
  const cursor = (await sut.execute({ accountId: "a", limit: 1 })).nextCursor!;
  const read = vi.spyOn(tags, "page");
  for (const filter of [
    { accountId: "b" },
    { accountId: "a", search: "test" },
  ]) {
    await expect(
      sut.execute({ ...filter, cursor, limit: 1 }),
    ).rejects.toMatchObject({ statusCode: 400 });
  }
  expect(read).not.toHaveBeenCalled();
});
