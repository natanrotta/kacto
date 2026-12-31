import { test, expect } from "../../fixtures/auth.fixture";

import { SignInPage } from "../../pages/auth/SignInPage.page";

test.use({
  storageState: { cookies: [], origins: [] },
  locale: "pt-BR",
  timezoneId: "America/Sao_Paulo",
  colorScheme: "light",
});

test("previews landscapes without changing the form or theme and returns to local time", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-06-01T15:10:00Z"));
  const signIn = new SignInPage(page);
  await signIn.goto();
  const menu = page.getByRole("button", { name: /^Paisagem/ });
  const email = signIn.emailInput;
  const scene = page.locator(".auth-landscape");
  await email.fill("teste@example.com");
  await expect(menu).toHaveAccessibleName(/12:10 · Meio-dia/);
  await menu.press("Enter");
  await expect(page.getByRole("menu")).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(menu).toHaveAccessibleName(/Noite/);
  await expect(menu).toBeFocused();
  await expect(scene).toHaveAttribute("data-period", "night");
  await expect(page.getByTestId("color-mode-light")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(email).toHaveValue("teste@example.com");

  await page.setViewportSize({ width: 390, height: 844 });
  await menu.click();
  await page.getByRole("menuitemradio", { name: /Horário local/ }).click();
  await expect(menu).toHaveAccessibleName(/12:10 · Meio-dia/);
  await expect(scene).toHaveAttribute("data-period", "noon");
  await expect(email).toHaveValue("teste@example.com");
});
