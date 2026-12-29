import { SYSTEM_ORIGIN } from "@modules/activity/domain/value-object/actor";
import { InMemoryContactsRepository } from "@modules/contacts/test/in-memory-contacts.repository";
import { InMemoryTagsRepository } from "@modules/contacts/test/in-memory-tags.repository";
import { ListTagsUseCase } from "./list-tags.use-case";

describe("ListTagsUseCase", () => {
  it("lists the account's tags by label, with their live contacts", async () => {
    const tags = new InMemoryTagsRepository();
    const contacts = new InMemoryContactsRepository(tags);
    const vip = tags.seed({ accountId: "a", label: "VIP" });
    const lead = tags.seed({ accountId: "a", label: "Lead" });
    tags.seed({ accountId: "b", label: "Alheia" });
    const add = (email: string) =>
      contacts.create({
        accountId: "a",
        name: email,
        nameSource: "USER",
        email,
        phone: null,
        tagIds: [vip.id],
        source: "MANUAL",
        origin: SYSTEM_ORIGIN,
      });
    await add("a@x.com");
    const gone = await add("b@x.com");
    await contacts.softDelete("a", gone.id, SYSTEM_ORIGIN);

    await expect(
      new ListTagsUseCase(tags).execute("a").then((page) => page.items),
    ).resolves.toEqual([
      { id: lead.id, label: "Lead", color: "blue", contactCount: 0 },
      { id: vip.id, label: "VIP", color: "blue", contactCount: 1 },
    ]);
  });
});

it("never loads contact counts for a picker-only editor", async () => {
  const tags = new InMemoryTagsRepository();
  const tag = tags.seed();
  tags.countOf = vi.fn(() => 99);
  const reader = { features: [], tagOptions: true };
  await expect(
    new ListTagsUseCase(tags).execute("a", reader).then((page) => page.items),
  ).resolves.toEqual([tag.toJSON()]);
  expect(tags.countOf).not.toHaveBeenCalled();
});

it("uses a count only when an overview has more tags, and resolves one tag in its own account", async () => {
  const tags = new InMemoryTagsRepository();
  const list = new ListTagsUseCase(tags);
  const tag = tags.seed({ label: "A" });
  tags.seed({ accountId: "b", label: "B" });
  const count = vi.spyOn(tags, "count");
  expect(await list.overview("a", 1)).toMatchObject({ total: 1 });
  expect(count).not.toHaveBeenCalled();
  tags.seed({ label: "C" });
  expect(await list.overview("a", 1)).toMatchObject({
    total: 2,
    items: [{ id: tag.id }],
  });
  expect(count).toHaveBeenCalledOnce();
  expect(await list.find("b", tag.id)).toBeNull();
  expect(await list.labels("b", [tag.id])).toEqual([]);
});
