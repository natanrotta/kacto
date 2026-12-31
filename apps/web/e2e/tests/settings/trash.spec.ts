import { randomUUID } from "node:crypto";
import { test, expect } from "../../fixtures/auth.fixture";
import { apiClient } from "../../fixtures/api-client";

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [375, 1280]) {
    test(`admin restores a contact from settings at ${width}px in ${colorScheme} mode`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme });
      await page.setViewportSize({ width, height: 800 });
      const suffix = randomUUID();
      const name = "Ana " + suffix;
      const contact = await apiClient.post<{ id: string }>("/contacts", {
        name,
        email: suffix + "@example.org",
      });
      await apiClient.delete("/contacts/" + contact.id);
      await page.goto("/settings?tab=trash");
      await expect(
        page.getByRole("tab", { name: /Contatos|Contacts/ }),
      ).toHaveAttribute("aria-selected", "true");
      const trigger = page.getByRole("button", {
        name: new RegExp("(Restore|Restaurar) " + name),
      });
      await expect(trigger).toBeVisible();
      await trigger.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await trigger.click();
      await dialog
        .getByRole("button", { name: /^(Restaurar|Restore)$/ })
        .click();
      await expect(dialog).toBeHidden();
      await expect(trigger).toHaveCount(0);
      const current = await apiClient.get<{ id: string }>(
        "/contacts/" + contact.id,
      );
      expect(current.id).toBe(contact.id);
      await apiClient.delete("/contacts/" + contact.id);
    });
  }
}
