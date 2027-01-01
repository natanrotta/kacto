import { test, expect } from "../../fixtures/auth.fixture";

for (const width of [390, 1280]) {
  test(`settings disclosures stay independent and preserve the current form at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 760 });
    await page.emulateMedia({
      reducedMotion: width === 390 ? "reduce" : "no-preference",
    });
    await page.goto("/settings");
    const account = page.getByTestId("settings-group-account");
    const support = page.getByTestId("settings-group-support");
    const integrations = page.getByTestId("settings-group-integrations");
    const close = page.getByTestId("settings-collapse-all");
    const nav = page.getByTestId("settings-nav");
    const field = page.getByRole("textbox", { name: /^nome$|^name$/i });
    const draft = (await field.inputValue()) + " rascunho";
    await field.fill(draft);
    await expect(account).toHaveAttribute("aria-expanded", "true");
    await expect(support).toHaveAttribute("aria-expanded", "false");
    await support.focus();
    await page.keyboard.press("Enter");
    await expect(support).toBeFocused();
    await expect(support).toHaveCSS("outline-offset", "-2px");
    await expect(nav.locator("..")).toHaveCSS("scrollbar-width", "none");
    await expect(support).toHaveAttribute("aria-expanded", "true");
    await integrations.click();
    await expect(account).toHaveAttribute("aria-expanded", "true");
    await expect(support).toHaveAttribute("aria-expanded", "true");
    await expect(integrations).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("settings-nav-api")).toBeInViewport();
    await support.click();
    await expect(support).toHaveAttribute("aria-expanded", "false");
    await expect(integrations).toHaveAttribute("aria-expanded", "true");
    await expect(nav.getByRole("group")).toHaveCount(2);
    await close.click();
    await expect(close).toBeFocused();
    await expect(nav.getByRole("group")).toHaveCount(0);
    await expect(nav.getByRole("list")).toHaveCount(0);
    await expect(field).toHaveValue(draft);
    await expect(page).toHaveURL(/\/settings$/);
    await account.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("Space");
    await page.keyboard.press("Space");
    await expect(page.getByTestId("settings-nav-profile")).toBeInViewport();
    await expect(nav.getByRole("group")).toHaveCount(1);
    await expect(field).toHaveValue(draft);
  });
}

test("retains focus when the menu changes orientation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto("/settings");
  const profile = page.getByTestId("settings-nav-profile");
  const collapse = page.getByTestId("settings-collapse-all");
  await profile.focus();
  await page.setViewportSize({ width: 390, height: 760 });
  await expect(page.getByTestId("settings-nav").getByRole("list")).toHaveCSS(
    "flex-direction",
    "row",
  );
  await expect(profile).toBeFocused();
  await collapse.focus();
  await page.setViewportSize({ width: 1280, height: 760 });
  await expect(page.getByTestId("settings-nav").getByRole("list")).toHaveCSS(
    "flex-direction",
    "column",
  );
  await expect(collapse).toBeFocused();

  await page.getByRole("heading", { level: 1 }).click();
  await expect(collapse).not.toBeFocused();
  await page.setViewportSize({ width: 390, height: 760 });
  await expect(page.getByTestId("settings-nav").getByRole("list")).toHaveCSS(
    "flex-direction",
    "row",
  );
  await expect(collapse).not.toBeFocused();
});
