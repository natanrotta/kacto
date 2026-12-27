import { test, expect } from "../../fixtures/auth.fixture";
import { apiClient } from "../../fixtures/api-client";

const endpoint = "/account/branding";

test("previews and saves the account brand, then restores the original theme", async ({
  page,
}) => {
  const original = await apiClient.get(endpoint);
  try {
    await page.goto("/settings");
    await page.getByTestId("settings-nav-account").click();
    const themes = page.getByRole("radiogroup", { name: "Tema da conta" });
    await expect(themes.getByRole("radio")).toHaveCount(21);
    const logo = page.getByTestId("brand-logo");
    const name = page.getByRole("textbox", { name: "Nome de exibição" });
    const save = page.getByTestId("save-button");
    const accent = () =>
      page
        .locator("html")
        .evaluate((element) =>
          getComputedStyle(element).getPropertyValue(
            "--chakra-colors-bg-brand-solid",
          ),
        );
    const blue = await accent();
    await name.fill("Estúdio Aurora");
    await themes.getByRole("radio", { name: "Jade" }).click();
    await logo.setInputFiles({
      name: "broken.png",
      mimeType: "image/png",
      buffer: Buffer.from("invalid"),
    });
    await expect(
      page.getByText(/Não foi possível usar a imagem/),
    ).toBeVisible();
    await logo.setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: await themes.screenshot(),
    });
    await expect(
      page.getByRole("button", { name: "Trocar logo" }),
    ).toBeVisible();
    await expect(page).toHaveTitle("Pingo");
    expect(await accent()).toBe(blue);
    await save.click();
    await expect(page).toHaveTitle("Estúdio Aurora");
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
      "href",
      /^data:image\/png;base64,/,
    );
    const mark = page.getByRole("img", { name: "Estúdio Aurora" });
    await expect(mark).toBeVisible();
    await expect(mark).toHaveCSS("border-radius", "10px");
    const green = await accent();
    expect(green).not.toBe(blue);
    await page.reload();
    await expect(name).toHaveValue("Estúdio Aurora");
    await expect(page).toHaveTitle("Estúdio Aurora");
    expect(await accent()).toBe(green);
    await expect(themes.getByRole("radio", { name: "Jade" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.getByTestId("user-menu-trigger").click();
    const menu = page.getByTestId("user-menu");
    await expect(
      menu.getByText("Estúdio Aurora", { exact: true }),
    ).toBeVisible();
    await expect(menu.locator('img[src^="data:image/png"]')).toHaveAttribute(
      "src",
      await mark.evaluate((image: HTMLImageElement) => image.src),
    );
    await page.keyboard.press("Escape");
    await page.getByTestId("settings-nav-preferences").click();
    await expect(
      page.getByText("Aparência e idioma do Estúdio Aurora neste navegador."),
    ).toBeVisible();
    await page.getByTestId("settings-nav-account").click();
    await page.getByRole("button", { name: "Restaurar padrão" }).click();
    await save.click();
    await expect(page).toHaveTitle("Pingo");
    expect(await accent()).toBe(blue);
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
      "href",
      /pingo-icon.svg$/,
    );
  } finally {
    await apiClient.put(endpoint, original);
  }
});
