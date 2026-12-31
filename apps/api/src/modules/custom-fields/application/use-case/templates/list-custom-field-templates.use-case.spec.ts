import { InMemoryCustomFieldTemplatesRepository } from "@modules/custom-fields/test/in-memory-custom-field-templates.repository";
import { ListCustomFieldTemplatesUseCase } from "./list-custom-field-templates.use-case";

it("lists the account's templates by name", async () => {
  const templates = new InMemoryCustomFieldTemplatesRepository();
  templates.seed({ name: "Venda" });
  templates.seed({ name: "Cadastro" });
  templates.seed({ name: "Outra", accountId: "b" });
  const list = await new ListCustomFieldTemplatesUseCase(templates).execute(
    "a",
  );
  expect(list.items.map(({ name }) => name)).toEqual(["Cadastro", "Venda"]);
});

it("returns twenty active templates per page and scopes cursors by state and account", async () => {
  const templates = new InMemoryCustomFieldTemplatesRepository();
  templates.seed({ name: "A", isArchived: true });
  for (let i = 0; i < 21; i++)
    templates.seed({ name: "Modelo " + String(i).padStart(2, "0") });
  const list = new ListCustomFieldTemplatesUseCase(templates);
  const first = await list.execute("a", { state: "active" });
  expect(first.items).toHaveLength(20);
  const cursor = first.meta.nextCursor!;
  const second = await list.execute("a", { state: "active", cursor });
  expect(second.items.map((t) => t.name)).toEqual(["Modelo 20"]);
  expect(second.meta.nextCursor).toBeNull();
  await expect(
    list.execute("a", { state: "archived", cursor }),
  ).rejects.toThrow();
  await expect(
    list.execute("b", { state: "active", cursor }),
  ).rejects.toThrow();
});

it("filters before pagination and rejects a cursor reused for another field type", async () => {
  const templates = new InMemoryCustomFieldTemplatesRepository();
  templates.seed({ name: "A", fields: [{ type: "DATE", isDeleted: true }] });
  templates.seed({ name: "B", fields: [{ type: "DATE" }, { type: "TEXT" }] });
  templates.seed({ name: "C", fields: [{ type: "DATE" }] });
  const list = new ListCustomFieldTemplatesUseCase(templates);
  const first = await list.execute("a", { fieldType: "DATE", limit: 1 });
  expect(first.items.map((t) => t.name)).toEqual(["B"]);
  expect(first.items[0]?.fields).toHaveLength(2);
  const cursor = first.meta.nextCursor!;
  const second = await list.execute("a", { fieldType: "DATE", cursor });
  expect(second.items.map((t) => t.name)).toEqual(["C"]);
  await expect(
    list.execute("a", { fieldType: "TEXT", cursor }),
  ).rejects.toThrow();
  await expect(list.execute("a", { cursor })).rejects.toThrow();
});
