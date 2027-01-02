import { test, expect } from "../../fixtures/auth.fixture";
import { apiClient } from "../../fixtures/api-client";
import { AppShellPage } from "../../pages/shell/AppShell.page";
import { ProfilePage } from "../../pages/settings/ProfilePage.page";

test.describe("Shell Navigation", () => {
  let shell: AppShellPage;

  test.beforeEach(async ({ page }) => {
    shell = new AppShellPage(page);
    await page.goto("/devices");
  });

  test("navigates through every rail item and marks the active one", async ({
    page,
  }) => {
    const targets = [
      {
        name: /^início$|^home$/i,
        url: "/",
        heading: /visão geral|overview/i,
      },
      {
        name: /^conversas$|^inbox$/i,
        url: /\/inbox$/,
        heading: /^conversas$|^inbox$/i,
      },
      {
        name: /^contatos$|^contacts$/i,
        url: /\/contacts$/,
        heading: /^contatos$|^contacts$/i,
      },
      {
        name: /^configurações$|^settings$/i,
        url: /\/settings$/,
        heading: /^configurações$|^settings$/i,
      },
    ];

    for (const target of targets) {
      await shell.clickNav(target.name);
      await expect(page).toHaveURL(target.url);
      await expect(
        page.getByRole("heading", { level: 1, name: target.heading }),
      ).toBeVisible();
      await expect(shell.navLink(target.name)).toHaveAttribute(
        "aria-current",
        "page",
      );
    }
  });

  test("switches the Home period and opens the contacts behind the metric", async ({
    page,
  }) => {
    await page.goto("/");
    const home = page.getByTestId("home");
    await expect(
      home.getByRole("link", { name: /novos contatos|new contacts/i }),
    ).toBeVisible();
    const month = page.getByRole("radio", { name: /30 (dias|days)/i });
    await month.click();
    await expect(month).toHaveAttribute("aria-checked", "true");
    await home
      .getByRole("link", { name: /novos contatos|new contacts/i })
      .click();
    await expect(page).toHaveURL("/contacts");
  });

  test("matches the active rail tab to the settings sidebar only in settings", async ({
    page,
  }) => {
    const tab = page.getByTestId("nav-active-tab");
    const sidebar = await page
      .getByTestId("settings-sidebar")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    await expect(tab).toHaveCSS("background-color", sidebar);
    for (const side of ["::before", "::after"]) {
      expect(
        await tab.evaluate(
          (el, pseudo) => getComputedStyle(el, pseudo).backgroundImage,
          side,
        ),
      ).toContain(sidebar);
    }
    const contacts = page.getByTestId("nav-contacts");
    await contacts.click();
    await expect(contacts).toHaveAttribute("aria-current", "page");
    const canvas = await page
      .locator("[data-app-scroll]")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    await expect(tab).toHaveCSS("background-color", canvas);
  });

  test("opens devices and message templates through settings and preserves direct links", async ({
    page,
  }) => {
    const settings = page.getByTestId("nav-settings");
    await expect(settings).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("settings-nav-devices")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await settings.click();
    await expect(page.getByTestId("settings-nav-profile")).toHaveAttribute(
      "aria-current",
      "page",
    );
    // The direct link opened Support. Selecting Profile keeps both groups open.
    const support = page.getByTestId("settings-group-support");
    await expect(support).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("settings-group-account")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await support.click();
    await expect(support).toHaveAttribute("aria-expanded", "false");
    await support.click();
    await expect(support).toHaveAttribute("aria-expanded", "true");
    await page.getByTestId("settings-nav-templates").click();
    await expect(page).toHaveURL(/settings\?tab=templates/);
    await expect(
      page.getByRole("heading", { name: /^Modelos de mensagem$/ }),
    ).toBeVisible();
    await page.getByTestId("settings-nav-devices").click();
    await expect(page).toHaveURL(/settings\?tab=devices/);
    await expect(page.getByTestId("devices-add")).toBeVisible();
    await page.goto("/templates");
    await expect(page.getByTestId("settings-nav-templates")).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("shows the name of a rail icon on hover and on keyboard focus", async ({
    page,
  }) => {
    await shell.navLink(/^conversas$|^inbox$/i).hover();
    await expect(shell.navTooltip(/^conversas$|^inbox$/i)).toBeVisible();

    await shell.navLink(/^conversas$|^inbox$/i).focus();
    await page.keyboard.press("Tab");
    await expect(shell.navLink(/^contatos$|^contacts$/i)).toBeFocused();
    await expect(shell.navTooltip(/^contatos$|^contacts$/i)).toBeVisible();
  });

  test("labels the avatar on hover and restores focus when the menu closes", async ({
    page,
  }) => {
    const hint = shell.navTooltip(
      /perfil e configurações|profile and settings/i,
    );
    await shell.userMenuTrigger.hover();
    await expect(hint).toBeVisible();

    await shell.openUserMenu();
    await expect(shell.userMenuSignOutItem).toBeVisible();
    await expect(hint).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(shell.userMenuTrigger).toBeFocused();
  });

  test("toggles color mode from the user menu", async () => {
    const before = await shell.getColorMode();

    await shell.toggleColorMode();

    // The preference is written inside the view transition callback.
    await expect.poll(() => shell.getColorMode()).not.toBe(before);
    expect(["light", "dark"]).toContain(await shell.getColorMode());
  });

  test("signs out and returns to the sign-in page", async ({ page }) => {
    // The signed-in session is shared across the whole suite (single seed
    // account, workers: 1) — a real sign-out bumps the seed user's
    // tokenVersion server-side and kills every later spec's storageState.
    // Fulfilling the request locally lets the SPA run its full client-side
    // sign-out path (clear user, clear query cache, redirect) without ever
    // reaching the real endpoint. Mirrors the real 204 the controller sends
    // (`AuthController.signOut`).
    await page.route("**/api/auth/sign-out", (route) =>
      route.fulfill({ status: 204 }),
    );

    await shell.signOut();

    await expect(page).toHaveURL(/\/sign-in/, { timeout: 10000 });
    await expect(shell.userMenuTrigger).not.toBeVisible();
  });

  test.describe("Profile language switch", () => {
    let profilePage: ProfilePage;

    test.beforeEach(async ({ page }) => {
      profilePage = new ProfilePage(page);
      await profilePage.goto();
    });

    test.afterEach(async () => {
      try {
        // The seed account's language is server-side state shared by the
        // whole suite — restore it even if the assertions above failed.
        await apiClient.put("/auth/profile", { language: "pt-BR" });
      } catch {
        // Best-effort cleanup — never fail the test on cleanup.
      }
    });

    test("switches the nav labels and restores pt-BR", async () => {
      await profilePage.selectLanguage("en");
      await expect(shell.navLink(/^settings$/i)).toBeVisible({
        timeout: 10000,
      });

      await profilePage.selectLanguage("pt-BR");
      await expect(shell.navLink(/^configurações$/i)).toBeVisible({
        timeout: 10000,
      });
    });
  });

  // ── Negative path ──────────────────────────────────────────────────────
  test("shows the 404 page for an unknown route with a back-home action", async ({
    page,
  }) => {
    await page.goto("/this-route-does-not-exist");

    await expect(shell.notFoundHeading).toBeVisible();

    await shell.notFoundBackHomeButton.click();
    await expect(page).toHaveURL("/", { timeout: 10000 });
  });

  test.describe("Mobile bottom nav", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("navigates via the bottom nav", async ({ page }) => {
      await shell.clickNav(/^início$|^home$/i);
      await expect(page).toHaveURL("/");
      await expect(page.getByTestId("home")).toBeVisible();
      await shell.clickNav(/^conversas$|^inbox$/i);

      await expect(page).toHaveURL(/\/inbox$/);
      await expect(
        page.getByRole("heading", { level: 1, name: /^conversas$|^inbox$/i }),
      ).toBeVisible();
    });

    test("shows every item, inside the bar", async () => {
      const links = shell.mainNav.getByRole("link");
      await expect(links).toHaveCount(10);
      await expect(
        shell.mainNav.getByRole("link", { name: /^(agenda|calendar)$/i }),
      ).toHaveAttribute("href", "/calendar");
      for (const link of await links.all()) {
        await expect(link).toBeInViewport({ ratio: 1 });
      }
    });
  });
});
