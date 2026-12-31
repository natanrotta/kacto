import { test, expect } from "../../fixtures/auth.fixture";

for (const scheme of ["light", "dark"] as const) {
  for (const width of [375, 1280]) {
    test(`background operations at ${width}px in ${scheme} mode`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme: scheme });
      await page.setViewportSize({ width, height: 800 });
      // Freeze the instant before the final write. Real workers cannot pause
      // deterministically at 999 and destructive tests would change the shared account.
      await page.route("**/api/bulk-operations", (route) =>
        route.fulfill({
          json: {
            ok: true,
            data: [
              {
                id: "f461dca2-3e40-40cb-9636-a5fd67cbf91e",
                kind: "deal",
                action: "move",
                total: 1000,
                prepared: 999,
                processed: 0,
                failed: 0,
                attempts: 0,
                status: "running",
                finishedAt: null,
              },
            ],
          },
        }),
      );
      await page.goto("/devices");
      const button = page.getByRole("button", { name: /99%/ });
      await expect(button).toBeVisible();
      await button.focus();
      await page.keyboard.press("Enter");
      const progress = page.getByRole("progressbar", {
        name: /Mover de etapa|Move/i,
      });
      await expect(progress).toBeInViewport({ ratio: 1 });
      await expect(progress).toHaveAttribute("aria-valuenow", "99");
      await page.keyboard.press("Escape");
      await expect(progress).toBeHidden();
      await expect(button).toBeFocused();
    });
  }
}
