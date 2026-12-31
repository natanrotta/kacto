import { test, expect } from "../../fixtures/auth.fixture";
import { AppShellPage } from "../../pages/shell/AppShell.page";

for (const scheme of ["light", "dark"] as const) {
  test.describe(`Progressive navigation in ${scheme} mode`, () => {
    test.use({
      colorScheme: scheme,
      viewport:
        scheme === "dark"
          ? { width: 390, height: 844 }
          : { width: 1280, height: 900 },
      contextOptions: {
        reducedMotion: scheme === "dark" ? "reduce" : "no-preference",
      },
    });

    test("keeps navigation and search usable while contacts load", async ({
      page,
    }) => {
      const shell = new AppShellPage(page);
      await page.goto("/devices");
      const contacts = shell.navLink(/^contatos$|^contacts$/i);
      await expect(contacts).toBeVisible();
      // Delay only the list. Let the real server, auth and response drive the page.
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/contacts/list*", async (route) => {
        await pending;
        await route.continue();
      });
      const search = page.getByRole("search").getByRole("textbox");
      const skeleton = page.getByTestId("table-skeleton");
      try {
        await contacts.press("Enter");
        await expect(contacts).toHaveAttribute("aria-current", "page");
        await expect(
          page.getByRole("heading", {
            level: 1,
            name: /^contatos$|^contacts$/i,
          }),
        ).toBeVisible();
        await expect(search).toBeVisible();
        await search.focus();
        await expect(skeleton).toBeVisible();
        await expect(skeleton.locator("..")).toHaveCSS("opacity", "1");
        await expect(skeleton.locator("..")).toHaveAttribute(
          "aria-busy",
          "true",
        );
        await expect(shell.mainNav).toBeVisible();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        if (scheme === "dark") {
          expect(
            await skeleton.evaluate(
              (node) =>
                node
                  .getAnimations({ subtree: true })
                  .filter((animation) => animation.playState === "running")
                  .length,
            ),
          ).toBe(0);
        }
      } finally {
        release();
      }
      await expect(skeleton).toHaveCount(0);
      await expect(search).toBeFocused();
    });
  });
}
