import { InMemoryEmailTemplatesRepository } from "@modules/email-marketing/test/in-memory-email-templates.repository";
import { ListEmailTemplatesUseCase } from "./list-email-templates.use-case";

describe("ListEmailTemplatesUseCase", () => {
  it("continues a search across timestamp ties without crossing filters or accounts", async () => {
    const templates = new InMemoryEmailTemplatesRepository();
    const sut = new ListEmailTemplatesUseCase(templates);
    for (let i = 0; i < 21; i++)
      templates.seed({ subject: "ABC %_", updatedAt: new Date(0) });
    templates.seed({ accountId: "b", subject: "abc %_" });
    templates.seed({ subject: "abc" });
    const first = await sut.execute("account-1", { search: "abc %_" });
    expect(first.items).toHaveLength(20);
    const cursor = first.meta.nextCursor!;
    const second = await sut.execute("account-1", { search: "abc %_", cursor });
    expect(second.items).toHaveLength(1);
    expect(second.meta.nextCursor).toBeNull();
    expect(
      new Set([...first.items, ...second.items].map((i) => i.id)).size,
    ).toBe(21);
    await expect(sut.execute("account-1", { cursor })).rejects.toThrow();
    await expect(
      sut.execute("b", { cursor, search: "abc %_" }),
    ).rejects.toThrow();
  });
  it("lists the account's live templates, the most recently edited first", async () => {
    const templates = new InMemoryEmailTemplatesRepository();
    const old = templates.seed({ accountId: "a", name: "Velho" });
    templates.seed({ accountId: "a", name: "Novo" });
    const gone = templates.seed({ accountId: "a", name: "Apagado" });
    templates.seed({ accountId: "b", name: "Alheio" });
    await templates.softDelete("a", gone.id);
    await templates.update("a", old.id, { subject: "editado" });

    const names = (
      await new ListEmailTemplatesUseCase(templates).execute("a")
    ).items.map((template) => template.name);
    expect(names).toEqual(["Velho", "Novo"]);
  });
});
