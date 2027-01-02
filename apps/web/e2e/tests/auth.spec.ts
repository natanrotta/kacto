import { test, expect } from "../fixtures/auth.fixture";
import { createLoginUser, readLoginCode } from "../fixtures/api-client";
import { SignInPage } from "../pages/auth/SignInPage.page";
import { RegisterPage } from "../pages/auth/RegisterPage.page";
import { ProfilePage } from "../pages/settings/ProfilePage.page";

// The isolated stack has no Google account. Keep the actual React provider,
// script loading, iframe hit target and credential callback in the flow.
const googleScript = "https://accounts.google.com/gsi/client**";
const googleFixture = {
  contentType: "application/javascript",
  body: `
    window.google = { accounts: { id: {
      initialize(options) { this.options = options },
      renderButton(container, { text }) {
        const frame = document.createElement("iframe");
        frame.title = "Google";
        frame.height = "40";
        frame.srcdoc = "<button>" + text + "</button>";
        frame.onload = () => {
          frame.contentDocument.querySelector("button").onclick = () =>
            this.options.callback({ credential: this.options.context });
        };
        container.replaceChildren(frame);
      }
    } } };
  `,
};

test.describe("auth", () => {
  test("the account links switch both the form and the Google action", async ({
    page,
    context,
  }) => {
    await context.clearCookies();
    const signIn = new SignInPage(page);
    const register = new RegisterPage(page);
    await page.route(googleScript, (route) => route.fulfill(googleFixture));
    // Never send the simulated credential to a real verifier.
    await page.route("**/api/auth/google", (route) =>
      route.fulfill({ status: 401, json: { ok: false } }),
    );
    const google = page.getByTestId("google-signin");
    const frame = google.getByTitle("Google");
    const action = frame.contentFrame().getByRole("button");
    await signIn.goto();
    await expect(google).toHaveAccessibleName(
      /entrar com google|sign in with google/i,
    );
    await expect(action).toHaveText("signin_with");
    await signIn.createAccountLink.click();
    await expect(page).toHaveURL("/register");
    await expect(register.nameInput).toBeVisible();
    await expect(register.submitButton).toBeVisible();
    await expect(google).toHaveAccessibleName(
      /criar conta com google|sign up with google/i,
    );
    await expect(action).toHaveText("signup_with");
    // Playwright's toBeVisible alone accepts transparent ancestors.
    await expect
      .poll(() =>
        frame.evaluate((el) => el.checkVisibility({ opacityProperty: true })),
      )
      .toBe(true);
    await register.emailInput.fill("invalid");
    const signup = page.waitForRequest("**/api/auth/google");
    await action.click();
    expect((await signup).postDataJSON()).toMatchObject({
      credential: "signup",
    });
    await expect(register.toast).toContainText(
      /criar conta com google|create account with google/i,
    );
    await register.signInLink.press("Enter");
    await expect(page).toHaveURL("/sign-in");
    await expect(register.nameInput).toBeHidden();
    await expect(signIn.submitButton).toBeVisible();
    await expect(google).toHaveAccessibleName(
      /entrar com google|sign in with google/i,
    );
    await expect(action).toHaveText("signin_with");
    const login = page.waitForRequest("**/api/auth/google");
    await action.press("Enter");
    expect((await login).postDataJSON()).toMatchObject({
      credential: "signin",
    });
  });

  test("retries a blocked Google script without losing the email draft", async ({
    page,
    context,
  }) => {
    await context.clearCookies();
    const register = new RegisterPage(page);
    await page.route(googleScript, (route) => route.abort("blockedbyclient"));
    await register.goto();
    await expect(page.getByRole("status")).toContainText(
      /botão do google|google button/i,
    );
    await register.nameInput.fill("Ana");
    await page.route(googleScript, (route) => route.fulfill(googleFixture));
    await page
      .getByRole("button", { name: /tentar novamente|try again/i })
      .press("Enter");
    await expect(
      page.getByTitle("Google").contentFrame().getByRole("button"),
    ).toHaveText("signup_with");
    await expect(register.nameInput).toHaveValue("Ana");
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
