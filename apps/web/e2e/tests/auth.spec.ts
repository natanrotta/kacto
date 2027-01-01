import { test, expect } from "../fixtures/auth.fixture";
import { createLoginUser, readLoginCode } from "../fixtures/api-client";
import { SignInPage } from "../pages/auth/SignInPage.page";
import { RegisterPage } from "../pages/auth/RegisterPage.page";
import { ProfilePage } from "../pages/settings/ProfilePage.page";

test.describe("auth", () => {
  test("the account links switch both the form and the Google action", async ({
    page,
    context,
  }) => {
    await context.clearCookies();
    const signIn = new SignInPage(page);
    const register = new RegisterPage(page);
    const google = page.getByTestId("google-signin");
    await signIn.goto();
    await expect(google).toContainText(/entrar com google|sign in with google/i);
    await signIn.createAccountLink.click();
    await expect(page).toHaveURL("/register");
    await expect(register.nameInput).toBeVisible();
    await expect(register.submitButton).toBeVisible();
    await expect(google).toContainText(/criar conta com google|sign up with google/i);
    await register.signInLink.press("Enter");
    await expect(page).toHaveURL("/sign-in");
    await expect(register.nameInput).toBeHidden();
    await expect(signIn.submitButton).toBeVisible();
    await expect(google).toContainText(/entrar com google|sign in with google/i);
  });

  test("switching entry tabs keeps the same page and restores the draft", async ({
    page,
    context,
  }) => {
    await context.clearCookies();
    const signIn = new SignInPage(page);
    await signIn.goto();
    await signIn.emailInput.fill("example@local.test");
    const tabs = page.getByRole("navigation");
    const original = await tabs.elementHandle();
    await tabs.getByRole("link", { name: /criar conta|create account/i }).click();
    await expect(page).toHaveURL("/register");
    await expect(signIn.emailInput).toHaveValue("");
    await tabs.getByRole("link", { name: /entrar|sign in/i }).click();
    await expect(page).toHaveURL("/sign-in");
    await expect(signIn.emailInput).toHaveValue("example@local.test");
    expect(await original?.evaluate((nav) => nav.isConnected)).toBe(true);
  });

  test("logs in through the UI with the e-mail code and opens the app", async ({
    page,
    context,
  }) => {
    // The setup user's login code may still be within its resend cooldown.
    const user = await createLoginUser();
    await context.clearCookies();
    const signIn = new SignInPage(page);
    await signIn.goto();
    await page.getByText(/manter conectado|keep me signed in/i).click();
    await signIn.signIn(user.email, user.password);

    // The local mail provider writes the code before the challenge appears.
    await expect(signIn.codeInput).toBeVisible();
    await expect(signIn.submitButton).toBeDisabled();
    await signIn.codeInput.fill(readLoginCode(user.email));
    await signIn.submit();

    await expect(page).toHaveURL("/", { timeout: 15000 });
    const cookies = await context.cookies();
    for (const name of ["kacto_at", "kacto_rt", "kacto_csrf", "kacto_session_only"]) {
      expect(cookies.find((cookie) => cookie.name === name)?.expires).toBe(-1);
    }
    await expect(page.getByRole("heading", { level: 1, name: /visão geral|overview/i })).toBeVisible();
  });

  test("an authenticated session can open settings", async ({ page }) => {
    const profile = new ProfilePage(page);
    await profile.goto();
    await expect(profile.pageTitle).toBeVisible();
    await expect(profile.fullNameInput).toBeVisible();
  });
});
