import { test, expect } from "../../fixtures/auth.fixture";
import { waitForSettledUi } from "../../fixtures/visual";
import { AppShellPage } from "../../pages/shell/AppShell.page";

test("changes the illustration with the account theme without moving the controls", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/marketplace");
  const shell = new AppShellPage(page);
  const banner = page.getByTestId("marketplace-carousel");
  const scene = banner.locator(":scope > [aria-hidden=true] > div").first();
  const action = page.getByTestId("marketplace-featured");
  await expect(action).toBeVisible();
  await waitForSettledUi(page);
  await expect(scene).toHaveCSS("background-image", /#sales-light/);
  const bounds = await action.boundingBox();
  await shell.toggleColorMode();
  await expect(scene).toHaveCSS("background-image", /#sales-dark/);
  expect(await action.boundingBox()).toEqual(bounds);
  await banner.getByRole("button", { name: "Próximo destaque" }).click();
  await expect(
    banner.locator(":scope > [aria-hidden=true] > div").nth(1),
  ).toHaveCSS("background-image", /#support-dark/);
});

test("previews and configures a pipeline before installing it on the account", async ({
  page,
}) => {
  await page.goto("/marketplace?tab=pipeline");
  await page.getByRole("button", { name: "Abrir Venda", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("marketplace-stages")).toContainText(
    "Proposta enviada",
  );
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByTestId("marketplace-confetti")).toHaveCount(0);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/pipeline/groups*", async (route) => {
    await pending;
    await route.continue();
  });
  const group = dialog.getByTestId("marketplace-pipeline-group");
  const apply = dialog.getByRole("button", { name: "Aplicar" });
  try {
    await dialog.getByRole("button", { name: /^Instalar/ }).click();
    await expect(apply).toBeDisabled();
    await expect(group).toHaveCount(0);
    await dialog.getByRole("textbox", { name: "Nome da pipeline" }).press("Enter");
    await expect(apply).toBeDisabled();
  } finally {
    release();
  }
  await expect(group).toBeVisible();
  await expect(apply).toBeEnabled();
  await group.click();
  const groupName = `Equipe E2E ${Date.now()}`;
  await page.getByRole("textbox", { name: "Buscar grupo" }).fill(groupName);
  await page.getByRole("button", { name: `Criar “${groupName}”` }).click();
  await expect(group).toContainText(groupName);
  const name = dialog.getByRole("textbox", { name: "Nome da pipeline" });
  const chosenName = `Vendas E2E ${Date.now()}`;
  await name.fill(chosenName);
  await dialog.getByRole("button", { name: "Ver prévia" }).click();
  await expect(dialog.getByText(chosenName, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Voltar aos ajustes" }).click();
  await expect(name).toHaveValue(/^Vendas E2E/);
  await expect(group).toContainText(groupName);
  await dialog.getByRole("button", { name: "Aplicar" }).click();
  await expect(
    dialog.getByRole("button", { name: "Abrir pipeline" }),
  ).toBeVisible();
  await expect(page.getByTestId("marketplace-confetti")).toBeVisible();
  await expect(page.getByTestId("marketplace-confetti")).toHaveCSS(
    "pointer-events",
    "none",
  );
  await expect(page.getByTestId("marketplace-confetti")).toHaveCount(0, {
    timeout: 8000,
  });
  await dialog.getByTestId("app-modal-cancel").click();
  await page.getByRole("tab", { name: /^Instalados/ }).click();
  await page.reload();
  await expect(
    page.getByRole("article").filter({
      has: page.getByRole("heading", { name: "Venda", exact: true }),
    }),
  ).toContainText("Instalado");
  await page.getByRole("button", { name: "Abrir Venda", exact: true }).click();
  const link = dialog.getByRole("link", { name: chosenName });
  const pipelineUrl = await link.getAttribute("href");
  expect(pipelineUrl).toMatch(/^\/pipeline\//);
  await expect(dialog.getByRole("button", { name: /^Instalar/ })).toHaveCount(
    0,
  );
  await dialog.getByRole("button", { name: "Desinstalar" }).click();
  const confirmation = page.getByRole("alertdialog");
  await expect(confirmation).toContainText("continuarão disponíveis");
  await confirmation.getByRole("button", { name: "Cancelar" }).click();
  await expect(link).toBeVisible();
  await dialog.getByRole("button", { name: "Desinstalar" }).click();
  await confirmation.getByRole("button", { name: "Desinstalar" }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Abrir Venda", exact: true }),
  ).toHaveCount(0);
  await page.goto("/marketplace?tab=pipeline");
  await page
    .getByRole("button", { name: "Instalar Venda", exact: true })
    .click();
  await expect(dialog.getByText(chosenName, { exact: true })).toBeVisible();
  await expect(dialog.getByTestId("marketplace-pipeline-group")).toHaveCount(0);
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await dialog.getByRole("button", { name: "Aplicar" }).click();
  await expect(
    dialog.getByRole("button", { name: "Abrir pipeline" }),
  ).toBeVisible();
  await expect(page.getByTestId("marketplace-confetti")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Abrir pipeline" }).click();
  await expect(page).toHaveURL(new URL(pipelineUrl!, page.url()).href);
  await expect(page).toHaveURL(/\/pipeline\//);
});

test("shows the featured kit and its email previews on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/marketplace");
  await page.getByTestId("marketplace-featured").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: /^E-mails/ }).click();
  await expect(dialog.getByText("Assunto:", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Aplicar" })).toHaveCount(0);
});

test("keeps the banner and filters still when browsing the grid", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto("/marketplace");
  const carousel = page.getByTestId("marketplace-carousel");
  const grid = page.getByTestId("marketplace-list");
  const modules = page.getByRole("tablist", { name: "Módulos" });
  await expect(carousel).toBeVisible();
  await waitForSettledUi(page);
  const bannerBox = await carousel.boundingBox();
  const moduleBox = await modules.boundingBox();
  const images = new Set<string>();
  const titles = [
    "Time comercial B2B",
    "Central de atendimento",
    "Marketing por e-mail",
  ];
  for (const [index, title] of titles.entries()) {
    await expect(carousel.getByRole("heading")).toHaveText(title);
    await expect(carousel).toHaveCSS("height", bannerBox!.height + "px");
    const active = carousel.locator(":scope > [aria-hidden=true]").nth(index);
    await expect(active).toHaveCSS("opacity", "1");
    const image = await active
      .locator(":scope > div")
      .evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(image).toMatch(/^url/);
    images.add(image);
    await carousel.getByRole("button", { name: "Próximo destaque" }).click();
  }
  expect(images.size).toBe(3);
  await grid.evaluate((el) => (el.scrollTop = 260));
  expect(await grid.evaluate((el) => el.scrollTop)).toBe(260);
  expect(await carousel.boundingBox()).toEqual(bannerBox);
  const cards = grid.getByRole("article");
  await expect(
    grid.getByRole("button", { name: /Mostrar mais|Carregar mais/ }),
  ).toHaveCount(0);
  for (let batch = 0; batch < 2; batch++) {
    const previousCount = await cards.count();
    await grid.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await expect(cards.nth(previousCount)).toBeVisible();
  }
  expect(await modules.boundingBox()).toEqual(moduleBox);
  expect(await carousel.boundingBox()).toEqual(bannerBox);
  for (const label of [
    /Campos personalizados/,
    /Pipelines/,
    /Kits por processo/,
  ]) {
    await modules.getByRole("tab", { name: label }).click();
    await expect(grid).toBeVisible();
    expect(await grid.evaluate((el) => el.scrollTop)).toBe(0);
    expect(await modules.boundingBox()).toEqual(moduleBox);
    expect(await carousel.boundingBox()).toEqual(bannerBox);
  }
});
