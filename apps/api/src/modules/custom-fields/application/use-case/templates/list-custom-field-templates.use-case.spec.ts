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
