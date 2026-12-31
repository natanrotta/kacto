import { randomUUID } from "node:crypto";
import { test, expect } from "../../fixtures/auth.fixture";
import { apiClient } from "../../fixtures/api-client";

async function deletedContact() {
  const suffix = randomUUID();
  const name = "Ana " + suffix;
  const { id } = await apiClient.post<{ id: string }>("/contacts", {
    name,
    email: suffix + "@example.org",
  });
  await apiClient.delete("/contacts/" + id);
  return { id, name };
}

async function verifyRestored(id: string) {
  const current = await apiClient.get<{ id: string }>("/contacts/" + id);
  expect(current.id).toBe(id);
  await apiClient.delete("/contacts/" + id);
}

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [375, 1280]) {
    test(`admin restores a contact from settings at ${width}px in ${colorScheme} mode`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme });
      await page.setViewportSize({ width, height: 800 });
      const { id, name } = await deletedContact();
      await page.goto("/settings?tab=trash");
      const filter = page.getByRole("button", {
        name: /Tipo de item: Contatos|Item type: Contacts/i,
      });
      await expect(filter).toBeVisible();
      await filter.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("menuitemradio", { name: /Contatos|Contacts/i }),
      ).toHaveAttribute("aria-checked", "true");
      await page.keyboard.press("Escape");
      await expect(filter).toBeFocused();

      const table = page.getByRole("table", { name: /Lixeira|Trash/i });
      const trigger = table.getByRole("button", {
        name: new RegExp("(Ações de|Actions for) " + name, "i"),
      });
      await expect(trigger).toBeInViewport();
      await trigger.focus();
      await page.keyboard.press("Enter");
      const restore = page.getByRole("menuitem", {
        name: /^(Restaurar|Restore)$/i,
      });
      await expect(restore).toBeVisible();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await trigger.click();
      await restore.click();
      await dialog
        .getByRole("button", { name: /^(Restaurar|Restore)$/i })
        .click();
      await expect(dialog).toBeHidden();
      await expect(trigger).toHaveCount(0);
      await verifyRestored(id);
    });
  }
}

test("admin reviews and restores multiple selected contacts", async ({
  page,
}) => {
  const contacts = [await deletedContact(), await deletedContact()];
  await page.goto("/settings?tab=trash");
  const table = page.getByRole("table", { name: /Lixeira|Trash/i });
  for (const { name } of contacts) {
    const box = table.getByRole("checkbox", { name: new RegExp(name, "i") });
    await box.focus();
    await page.keyboard.press("Space");
    await expect(box).toBeChecked();
  }
  const action = page.getByRole("button", {
    name: /^(Restaurar|Restore) \(2\)$/i,
  });
  await action.click();
  const dialog = page.getByRole("dialog");
  for (const { name } of contacts)
    await expect(dialog.getByText(name)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(action).toBeFocused();
  await action.click();
  await dialog.getByRole("button", { name: /^(Restaurar|Restore)$/i }).click();
  await expect(dialog).toBeHidden();
  for (const { id, name } of contacts) {
    await expect(table.getByText(name)).toHaveCount(0);
    await verifyRestored(id);
  }
});
