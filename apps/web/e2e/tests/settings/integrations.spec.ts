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

  await page.getByTestId("settings-group-integrations").click();
  await page.getByTestId("settings-nav-api").click();
  await expect(page.getByTestId("api-tokens-panel")).toBeVisible();
  await expect(page.getByTestId("connect-curl")).toBeVisible();
  await page.getByTestId("settings-nav-mcp").click();
  await expect(page).toHaveURL(/settings\?tab=mcp/);
  await expect(page.getByTestId("api-status-mcp-url")).toBeVisible();
  await expect(page.getByTestId("connect-curl")).toHaveCount(0);
  await page.getByTestId("settings-nav-webhooks").click();
  await expect(page.getByTestId("account-webhooks")).toBeVisible();
  expect(await visibility.evaluate((result) => result.hidden)).toBe(false);
});

test("changes the MCP catalog in the token configuration without changing the login URL", async ({
  page,
}) => {
  await page.goto("/settings");
  await page.getByTestId("settings-group-integrations").click();
  await page.getByTestId("settings-nav-mcp").click();
  const panel = page.getByTestId("connect-panel");
  await panel.getByRole("radio", { name: "Token", exact: true }).click();
  const profile = panel.getByRole("combobox", {
    name: "Perfil de ferramentas",
  });
  const config = panel.getByTestId("connect-mcp-config");
  await expect(profile).toHaveText("Completo");
  await expect(config).not.toContainText("?profile=");
  await profile.click();
  await panel.getByRole("option", { name: "Análises · leitura" }).click();
  await expect(config).toContainText("?profile=analytics");
  await panel.getByRole("radio", { name: "Entrar com a conta" }).click();
  await expect(panel).not.toContainText("?profile=");
  await expect(profile).not.toBeVisible();
});

test("fetches the next token page only when requested", async ({ page }) => {
  const cursors: (string | null)[] = [];
  await page.route("**/account/api-tokens*", async (route) => {
    const request = route.request();
    if (request.method() !== "GET") return route.continue();
    const cursor = new URL(request.url()).searchParams.get("cursor");
    cursors.push(cursor);
    const items = Array.from({ length: cursor ? 1 : 20 }, (_, index) => {
      const id = String(cursor ? 21 : index + 1);
      return {
        id,
        name: "Integration " + id,
        prefix: "demo",
        agentIds: [],
        agentAccess: "all",
        createdAt: "2026-01-01T00:00:00Z",
        lastUsedAt: null,
      };
    });
    await route.fulfill({
      json: {
        ok: true,
        data: {
          items,
          meta: {
            limit: 20,
            mode: "cursor",
            nextCursor: cursor ? null : "next",
          },
        },
      },
    });
  });
  await page.goto("/settings");
  await page.getByTestId("settings-group-integrations").click();
  await page.getByTestId("settings-nav-api").click();
  const panel = page.getByTestId("api-tokens-panel");
  await expect(
    panel.getByText("Integration 20", { exact: true }),
  ).toBeVisible();
  expect(cursors).toEqual([null]);
  await page.getByTestId("api-tokens-more").click();
  await expect(
    panel.getByText("Integration 21", { exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("api-tokens-more")).toHaveCount(0);
  expect(cursors).toEqual([null, "next"]);
});
