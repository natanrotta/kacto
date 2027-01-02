import { test, expect } from "../../fixtures/auth.fixture";

test("finds an example, edits it, compares themes and reads actual module usage and source", async ({
  page,
}) => {
  await page.goto("/devices");
  const guide = page.getByRole("link", { name: "Style guide" });
  await guide.hover();
  await expect(page.getByRole("tooltip",{name:/Style guide · DEV/})).toBeVisible();
  await guide.click();
  await expect(page).toHaveURL(/\/dev\/styleguide\/acoes\/buttons$/);
  const search = page.getByRole("textbox", { name: "Buscar na biblioteca" });
  // The URL changes before the lazy route installs its keyboard listener.
  await expect(search).toBeVisible();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await search.fill("naoexiste");
  await expect(page.getByText("Nenhum resultado")).toBeVisible();
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await search.fill("botoes");
  await search.press("ArrowDown");
  const item = page.getByRole("link", { name: "Botão", exact: true });
  await expect(item).toBeFocused();
  await item.press("Enter");
  await expect(item).toHaveAttribute("aria-current", "page");

  const main = page.getByRole("main", { name: "Documentação do componente" });
  const label = main.getByLabel("children", { exact: true });
  await label.fill("Criar projeto");
  const example = main.getByRole("button", { name: "Criar projeto" });
  await expect(example).toBeVisible();
  await main.getByRole("button", { name: "disabled", exact: true }).click();
  await expect(example).toBeDisabled();
  await main.getByRole("button", { name: "Reiniciar exemplo" }).click();
  await expect(label).toHaveValue("Salvar");
  await main.getByText("375px", { exact: true }).click();
  const grid = main.getByRole("button", { name: "Mostrar grade" });
  await grid.click();
  await expect(grid).toHaveAttribute("aria-pressed", "false");
  await main
    .getByRole("button", { name: "Ampliar área de teste" })
    .press("Enter");
  const restore = main.getByRole("button", { name: "Restaurar área de teste" });
  await expect(restore).toBeFocused();
  await restore.press("Enter");
  await label.fill("Edição temporária");
  await main.getByRole("tab", { name: "Comparar" }).click();
  await expect(main.getByText("Edição temporária")).toHaveCount(0);
  for (const name of ["Claro", "Escuro"])
    await expect(main.getByRole("heading", { name })).toBeVisible();
  await main.getByRole("button", { name: "Testar Secundário" }).click();
  await expect(label).toHaveValue("Exportar");
  await main.getByRole("tab", { name: "Uso" }).click();
  await expect(main.getByText(/contacts/)).toBeVisible();
  await main.getByRole("tab", { name: "Código" }).click();
  await expect(
    main.getByRole("button", { name: "Copiar código" }),
  ).toBeVisible();
  await expect(main.locator("pre")).toContainText("buttonRecipe");
  await page
    .getByRole("banner")
    .getByRole("link", { name: "Voltar ao Kacto CRM" })
    .click();
  await expect(page).toHaveURL("/");
});

test("uses the catalog drawer at phone width and recovers from an invalid link", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/devices");
  const guide = page.getByRole("link", { name: "Style guide" });
  await guide.click();
  await expect(page).toHaveURL(/\/dev\/styleguide\/acoes\/buttons$/);
  await expect(
    page.getByRole("heading", { name: "Botão", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Biblioteca" }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("textbox", { name: "Buscar na biblioteca" })
    .fill("StatusBadge");
  await dialog.getByRole("link", { name: "Status, tags e contadores" }).click();
  await expect(
    page.getByRole("heading", { name: "Status, tags e contadores" }),
  ).toBeVisible();
  await expect(dialog).toBeHidden();
  await page.goto("/dev/styleguide/acoes/inexistente");
  await expect(page).toHaveURL(/\/dev\/styleguide\/acoes\/buttons$/);
});

test("keeps the last rail link reachable by keyboard on short screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 480 });
  await page.goto("/devices");
  await page.getByTestId("nav-settings").focus();
  await page.keyboard.press("End");
  await expect(page.getByTestId("nav-marketplace")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  const guide = page.getByRole("link", { name: "Style guide" });
  await expect(guide).toBeFocused();
  await expect(guide).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("user-menu-trigger")).toBeInViewport({
    ratio: 1,
  });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/dev\/styleguide\/acoes\/buttons$/);
});

test("keeps the requested rows when grouping a table and filters semantic colors", async ({
  page,
}) => {
  await page.goto("/dev/styleguide/dados/table");
  const main = page.getByRole("main");
  const rows = main.getByLabel("rows", { exact: true });
  await rows.fill("5");
  const fifth = main.getByText("Vendas 5", { exact: true });
  await expect(fifth).toBeVisible();
  await main.getByRole("button", { name: "grouped", exact: true }).click();
  await expect(fifth).toBeVisible();
  await rows.fill("2");
  await expect(fifth).toHaveCount(0);
  await expect(main.getByText("@cuidda", { exact: true })).toHaveCount(0);
  await page.goto("/dev/styleguide/fundamentos/colors");
  await page.getByRole("textbox", { name: "Filtrar tokens" }).fill("chat.out");
  await expect(
    main.getByRole("button", { name: "Copiar chat.out", exact: true }),
  ).toBeVisible();
  await expect(main.getByText("bg.surface", { exact: true })).toHaveCount(0);
  await main.getByRole("tab", { name: "Uso" }).click();
  await expect(main.getByText(/Escolha pelo papel da cor/)).toBeVisible();
  await main.getByRole("tab", { name: "Código" }).click();
  await expect(main.locator("pre")).toContainText("semanticTokens");
});

test("uses the full guide panel with the same gutters as the toolbar", async ({
  page,
}) => {
  await page.goto("/dev/styleguide/fundamentos/colors");
  const main = page.getByRole("main");
  const tabs = main.getByRole("tablist");
  await expect(
    main.getByRole("heading", { name: "Cores semânticas" }),
  ).toBeVisible();
  for (const width of [1793, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    // Read both rectangles after the sidebar has switched to its new layout.
    const library = page.getByRole("textbox", { name: "Buscar na biblioteca" });
    if (width === 390) await expect(library).toHaveCount(0);
    else await expect(library).toBeVisible();
    const gutter = await page
      .getByRole("banner")
      .evaluate((header) => parseFloat(getComputedStyle(header).paddingLeft));
    const panel = await main.evaluate((el) => ({
      left: el.getBoundingClientRect().left,
      width: el.clientWidth,
    }));
    const strip = await tabs.boundingBox();
    expect(strip?.x).toBeCloseTo(panel.left + gutter, 0);
    expect(strip?.width).toBeCloseTo(panel.width - 2 * gutter, 0);
  }
});

test("returns to the app from the guide logo and the mobile brand text", async ({
  page,
}) => {
  const brand = page
    .getByRole("link", { name: "Voltar ao Kacto CRM" })
    .filter({ hasText: "Style guide" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dev/styleguide/fundamentos/colors");
  await brand.locator("img").click();
  await expect(page).toHaveURL("/");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dev/styleguide");
  await page.getByRole("button", { name: "Biblioteca" }).click();
  await brand.getByText("Kacto CRM", { exact: true }).click();
  await expect(page).toHaveURL("/");
});
