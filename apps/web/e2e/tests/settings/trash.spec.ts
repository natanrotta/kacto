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

test.describe("Trash date filter", () => {
  test.use({ timezoneId: "America/Sao_Paulo" });

  test("marks the last local day of the month as today after midnight UTC", async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date("2027-02-01T01:00:00Z"));
    await page.goto("/settings?tab=trash");
    const period = page.getByTestId("panel-toolbar").getByRole("button", {
      name: /Excluído em|Deleted (on|at)/i,
    });
    await period.click();
    const calendar = page.getByRole("menu");
    const today = calendar.locator('[aria-current="date"]');
    await expect(today).toHaveAttribute("data-value", "2027-01-31");
    await expect(today.getByRole("button")).toBeEnabled();
    await today.getByRole("button").click();
    await expect(period).toHaveAttribute("data-active", "true");
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [375, 1280]) {
    test(`admin restores a contact from settings at ${width}px in ${colorScheme} mode`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme });
      await page.setViewportSize({ width, height: 800 });
      const { id, name } = await deletedContact();
      await page.goto("/settings?tab=trash");
      const toolbar = page.getByTestId("panel-toolbar");
      const search = toolbar.getByRole("textbox", {
        name: /Buscar na lixeira|Search trash/i,
      });
      const filtered = page.waitForResponse((res) => {
        if (
          !res.url().endsWith("/api/trash/list") ||
          res.request().method() !== "POST"
        )
          return false;
        const body = res.request().postDataJSON();
        return body.search === name && !!body.from && !!body.to;
      });
      await search.fill(name);
      const period = toolbar.getByRole("button", {
        name: /Excluído em|Deleted (on|at)/i,
      });
      await period.click();
      const calendar = page.getByRole("menu");
      await calendar.locator("[data-today]").first().click();
      await expect(period).toHaveAttribute("data-active", "true");
      await page.keyboard.press("Escape");
      await expect(period).toBeFocused();
      expect((await filtered).ok()).toBe(true);
      const filter = toolbar.getByRole("button", {
        name: /Tipo de item: Contatos|Item type: Contacts/i,
      });
      await expect(filter).toBeVisible();
      await filter.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("menuitemradio", { name: /Contatos|Contacts/i }),
      ).toHaveAttribute("aria-checked", "true");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expect(filter).toBeFocused();

      const table = page.getByRole("table", { name: /Lixeira|Trash/i });
      const trigger = table.getByRole("button", {
        name: new RegExp("(Ações de|Actions for) " + name, "i"),
      });
      await expect(trigger).toBeInViewport();
      const box = table.getByRole("checkbox", { name: new RegExp(name, "i") });
      await expect(box).toBeEnabled();
      await box.focus();
      await expect(box).toBeFocused();
      await box.press("Space");
      const bar = page.getByRole("region", {
        name: /Ações da seleção na lixeira|Actions for selected trash/i,
      });
      await expect(bar).toBeInViewport({ ratio: 1 });
      await expect(
        bar.getByRole("button", { name: /^(Restaurar|Restore) / }),
      ).toBeVisible();
      await expect(
        toolbar.getByRole("button", { name: /Restaurar|Restore/ }),
      ).toHaveCount(0);
      await expect
        .poll(async () => (await bar.boundingBox())?.y ?? 0)
        .toBeGreaterThan(600);
      await bar
        .getByRole("button", { name: /Limpar seleção|Clear selection/i })
        .focus();
      await page.keyboard.press("Enter");
      await expect(bar).toBeHidden();
      await expect(box).toBeFocused();
      await expect(box).not.toBeChecked();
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

test("the last trash row and its menu stay reachable above the mobile selection bar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 720 });
  const items = Array.from({ length: 20 }, (_, i) => ({
    entity: "contact",
    id: randomUUID(),
    generation: randomUUID(),
    version: "1",
    label: "Pessoa " + (i + 1),
    deletedAt: "2026-03-01T14:00:00Z",
    expiresAt: "2026-03-31T14:00:00Z",
    conflict: null,
  }));
  await page.route("**/api/trash/list", (route) => {
    const { search } = route.request().postDataJSON();
    const rows = search
      ? items.map((item) => ({ ...item, label: search + " " + item.label }))
      : items;
    return route.fulfill({
      json: { ok: true, data: { items: rows, next: null } },
    });
  });
  await page.goto("/settings?tab=trash");
  const table = page.getByRole("table", { name: /Lixeira|Trash/i });
  await table.getByRole("checkbox", { name: /Pessoa 1$/ }).focus();
  await page.keyboard.press("Space");
  const bar = page.getByRole("region", {
    name: /Ações da seleção na lixeira|Actions for selected trash/i,
  });
  await expect(bar).toBeInViewport({ ratio: 1 });
  await table.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await page.getByRole("main").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  const last = table.getByRole("row").filter({ hasText: "Pessoa 20" });
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect
    .poll(async () => {
      const row = await last.boundingBox();
      const actions = await bar.boundingBox();
      return !!row && !!actions && row.y + row.height <= actions.y;
    })
    .toBe(true);
  const trigger = last.getByRole("button", { name: /Pessoa 20/ });
  await trigger.click();
  await expect(
    page.getByRole("menuitem", { name: /^(Restaurar|Restore)$/i }),
  ).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(bar).toBeVisible();

  const search = page.getByRole("textbox", {
    name: /Buscar na lixeira|Search trash/i,
  });
  await search.fill("Outra");
  await expect(
    table.getByText("Outra Pessoa 1", { exact: true }),
  ).toBeInViewport();
  await expect(bar).toBeHidden();
  await expect.poll(() => table.evaluate((el) => el.scrollTop)).toBe(0);
});
