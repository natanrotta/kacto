import { test, expect } from "../../fixtures/auth.fixture";

test("keeps settings visible on the first visit to each integration", async ({
  page,
}) => {
  await page.goto("/settings");
  const nav = page.getByTestId("settings-nav");
  await expect(nav).toBeVisible();
  const visibility = await nav.evaluateHandle((element) => {
    const result = { hidden: false };
    const check = () => {
      if (!element.getClientRects().length) result.hidden = true;
      else requestAnimationFrame(check);
    };
    check();
    return result;
  });

  await page.getByTestId("settings-nav-api").click();
  await expect(page.getByTestId("api-tokens-panel")).toBeVisible();
  await page.getByTestId("settings-nav-webhooks").click();
  await expect(page.getByTestId("account-webhooks")).toBeVisible();
  expect(await visibility.evaluate((result) => result.hidden)).toBe(false);
});

test("changes the MCP catalog in the token configuration without changing the login URL", async ({
  page,
}) => {
  await page.goto("/settings");
  await page.getByTestId("settings-nav-api").click();
  const panel = page.getByTestId("connect-panel");
  await panel.getByRole("radio", { name: "Token", exact: true }).click();
  const profile = panel.getByRole("combobox", {
    name: "Perfil de ferramentas",
  });
  const config = panel.getByTestId("connect-mcp-config");
  await expect(profile).toHaveValue("full");
  await expect(config).not.toContainText("?profile=");
  await profile.selectOption("analytics");
  await expect(config).toContainText("?profile=analytics");
  await panel.getByRole("radio", { name: "Entrar com a conta" }).click();
  await expect(panel).not.toContainText("?profile=");
  await expect(profile).not.toBeVisible();
});
