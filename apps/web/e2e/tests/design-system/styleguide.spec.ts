import { test, expect } from "../../fixtures/auth.fixture";

test("explores a catalog entry from the rail and switches between samples, usage and source", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("nav-styleguide").click();
  await expect(
    page.getByRole("heading", { name: "Botão", level: 1 }),
  ).toBeVisible();
  await page.keyboard.press("/");
  const search = page.getByPlaceholder("Buscar na biblioteca");
  await expect(search).toBeFocused();
  await search.fill("statusbadge");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/dev\/styleguide\/dados\/tags$/);
  const main = page.getByRole("main");
  const label = main.getByLabel("label", { exact: true });
  await label.fill("Disponível");
  await expect(main.getByText("Disponível", { exact: true })).toBeVisible();
  await main.getByRole("tab", { name: "Comparar" }).click();
  await expect(main.getByText("Disponível", { exact: true })).toHaveCount(0);
  await main.getByRole("button", { name: "Testar Sem ponto" }).click();
  await expect(page).toHaveURL(/\/dados\/tags#sem-ponto$/);
  await page.reload();
  await expect(label).toHaveValue("Rascunho");
  await page.goBack();
  await expect(label).toHaveValue("Conectado");
  await main.getByRole("tab", { name: "Uso" }).click();
  await expect(
    main.getByText(/design-system\/data\/StatusBadge.tsx/),
  ).toBeVisible();
  await expect(main.getByText(/\bdevices\b/).first()).toBeVisible();
  await expect(main.getByText(/\bdevelopment\b/)).toHaveCount(0);
  await main.getByRole("tab", { name: "Código" }).click();
  await expect(main.locator("pre code")).toContainText("editable(StatusBadge");
});

test("opens the mobile library, filters tokens and closes the drawer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dev/styleguide");
  await page.getByRole("button", { name: "Biblioteca" }).click();
  const drawer = page.getByRole("dialog");
  await drawer
    .getByPlaceholder("Buscar na biblioteca")
    .fill("fundamentos cores");
  await drawer.getByRole("link", { name: "Cores semânticas" }).click();
  await expect(drawer).toBeHidden();
  await page.getByPlaceholder("Filtrar tokens").fill("chat.out");
  await expect(page.getByText("chat.out", { exact: true })).toBeVisible();
  await expect(page.getByRole("main")).toBeInViewport();
});

for (const mobile of [false, true]) {
  test(`the ${mobile ? "drawer" : "sidebar"} logo returns to the home page`, async ({
    page,
  }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/styleguide/acoes/controls");
    if (mobile) await page.getByRole("button", { name: "Biblioteca" }).click();
    const logo = page
      .getByRole("link", { name: "Voltar ao Kacto CRM" })
      .filter({ hasText: "Kacto CRM" });
    await expect(logo).toHaveAttribute("href", "/");
    const mark = logo.locator("img");
    await expect(mark).toHaveCSS("object-fit", "contain");
    await expect
      .poll(() =>
        mark.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);
    await logo.click();
    await expect(page).toHaveURL("/");
    await expect(page.getByTestId("home")).toBeVisible();
  });
}

test("compares surfaces and finds brand and spacing examples on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dev/styleguide/fundamentos/theme");
  const main = page.getByRole("main");
  await main.getByRole("tab", { name: "Comparar" }).click();
  await expect(main.getByText("bg.canvas", { exact: true })).toHaveCount(2);

  await page.getByRole("button", { name: "Biblioteca" }).click();
  const search = page.getByPlaceholder("Buscar na biblioteca");
  await search.fill("fundamentos espacam");
  await search.press("Enter");
  await main
    .getByRole("button", { name: "Espaçamento 8", exact: true })
    .click();
  await main.getByRole("button", { name: "Raio full" }).click();
  await expect(main.getByText('gap={8} borderRadius="full"')).toBeVisible();
  await expect
    .poll(() => main.evaluate((node) => node.scrollWidth <= node.clientWidth))
    .toBe(true);

  await page.getByRole("button", { name: "Biblioteca" }).click();
  await search.fill("fundamentos marca");
  await search.press("Enter");
  await expect(
    main.getByRole("heading", { name: "Marca e canais" }),
  ).toBeVisible();
  await expect(main.getByText("Canais", { exact: true })).toBeVisible();
});
