import assert from "node:assert/strict";
import { deviceId } from "./fixtures.mjs";
export async function exercise({
  name,
  kind,
  url,
  size,
  state,
  page,
  cy,
  go,
  wait,
  mark,
  sample,
  extra,
  requests,
  emit,
}) {
  const hit = (phase, path) =>
    requests.some((r) => r.phase === phase && r.key.endsWith(path));
  const escape = () => page.keyboard.press("Escape");
  if (name === "contacts") {
    assert(
      !requests.some((r) =>
        [
          "/tags",
          "/tags/page",
          "/email-marketing/campaigns",
          "/email-marketing/campaigns/options",
          "/custom-fields/templates",
        ].includes(r.key),
      ),
    );
    mark("tags");
    await cy("contacts-tags-filter").click();
    await page
      .locator("[role=group] input[type=checkbox]")
      .first()
      .waitFor({ state: "attached" });
    assert.equal((await sample()).tags, 20);
    for (const total of [40, 41]) {
      await page
        .locator("[role=group] input[type=checkbox]")
        .first()
        .evaluate((el) => {
          const scroll = el.closest("[role=group]");
          scroll.scrollTop = scroll.scrollHeight;
        });
      assert.equal((await sample(650)).tags, total);
    }
    mark("fechar tags");
    await escape();
    await sample();
    mark("campanhas");
    await cy("contacts-campaigns-filter").click();
    const options = cy("campaign-filter-option");
    await options.first().waitFor({ state: "attached" });
    for (const total of [20, 40, 41]) {
      if (total > 20)
        await options.first().evaluate((el) => {
          const scroll = el.closest("[role=group]");
          scroll.scrollTop = scroll.scrollHeight;
        });
      await sample(650);
      assert.equal(await options.count(), total);
    }
    await escape();
    mark("novo");
    await cy("contacts-new").click();
    await cy("contact-form").waitFor();
    await sample();
    mark("fechar formulário");
    await escape();
    await cy("contact-form").waitFor({ state: "hidden" });
    await sample();
    mark("seleção");
    await cy("data-table-row")
      .first()
      .locator("input[type=checkbox]")
      .check({ force: true });
    await cy("contacts-bulk-add-tag").click();
    await sample();
    mark("lote");
    await page
      .getByRole("menuitem", { name: "Etiqueta 1", exact: true })
      .first()
      .click();
    await sample(750);
    assert(hit("lote", "/contacts/bulk"));
  }
  if (name === "url")
    assert(
      JSON.stringify(
        requests.find((r) => r.key === "/contacts/list").args,
      ).includes("tg1"),
    );
  if (name === "table") {
    mark("fim");
    await cy("data-table-row")
      .first()
      .evaluate((el) => {
        for (let p = el.parentElement; p; p = p.parentElement)
          if (p.scrollHeight > p.clientHeight) p.scrollTop = p.scrollHeight;
      });
    await sample(700, true);
    await page.getByText("Pessoa 9999", { exact: true }).first().waitFor();
  }
  if (name === "cancel") {
    mark("cancelar");
    await cy("contact-import-widget-cancel").click();
    await page.getByRole("button", { name: "Sim, cancelar" }).click();
    await page.getByText("Importação cancelada").first().waitFor();
    await sample();
    assert(!state.importing);
  }
  if (name === "picker") {
    mark("abrir criação");
    await cy("pipeline-stage-add-deal").first().click();
    await cy("pipeline-deal-tags").click();
    await page.getByRole("option").first().waitFor();
    for (const total of [20, 40, 41]) {
      if (total !== 20) {
        mark("opções " + total);
        await page
          .getByRole("listbox")
          .last()
          .evaluate((el) => {
            el.scrollTop = el.scrollHeight;
          });
      }
      assert.equal((await sample(650)).options, total);
    }
    await escape();
  }
  if (name === "inbox" || name === "volume") {
    assert(!requests.some((r) => r.key.endsWith("/chats/messages")));
    const rows = cy("chat-list-row");
    mark("seleção e leitura");
    await rows.first().click();
    await cy("chat-row").first().waitFor();
    await sample(800, true);
    if (name === "volume") return;
    mark("anteriores");
    const scroller = cy("chat-conversation")
      .locator("[data-virtuoso-scroller]")
      .first();
    for (let i = 0; i < 6 && !requests.some((r) => r.args.before); i++) {
      await scroller.evaluate((el) => {
        el.scrollTop = 0;
      });
      await wait(250);
    }
    await sample(450);
    assert(requests.some((r) => r.phase === "anteriores" && r.args.before));
    mark("confirmar leitura");
    await scroller.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await sample(2100);
    assert(requests.some((r) => r.key.endsWith("/chats/read")));
    mark("ficha");
    await cy("chat-details-toggle").click();
    await cy("contact-form").waitFor();
    await sample();
    mark("fechar ficha");
    await escape();
    await cy("contact-form").waitFor({ state: "hidden" });
    await sample();
    mark("digitar");
    const input = cy("composer-field");
    await input.focus();
    extra.frames = await page.evaluate(async () => {
      const el = document.activeElement;
      const frames = [];
      for (let i = 0; i < 48; i++) {
        const start = performance.now();
        document.execCommand("insertText", false, "a");
        await new Promise(requestAnimationFrame);
        frames.push(Number((performance.now() - start).toFixed(1)));
      }
      if (!(el.value || el.innerText).includes("aaaa"))
        throw Error("digitação");
      return frames;
    });
    await sample();
    mark("mensagem");
    state.fresh = true;
    emit({
      type: "message.created",
      deviceId,
      chatId: "chat-0",
      messageId: "fresh",
      direction: "inbound",
    });
    await sample(1350);
    assert(hit("mensagem", "/chats/messages"));
    mark("troca rápida");
    for (const i of [1, 2, 0]) await rows.nth(i).click();
    await sample(850);
  }
  if (name.startsWith("pipeline-")) {
    const columns = page.locator("[data-stage-list]");
    for (const dir of ["ida", "volta"]) {
      mark(dir);
      for (let n = 0; n < size; n++) {
        const i = dir === "ida" ? n : size - 1 - n;
        await columns.nth(i).scrollIntoViewIfNeeded();
        await wait(160);
      }
      await sample(650, true);
    }
    assert.equal(
      new Set(requests.map((r) => r.args.stageId).filter(Boolean)).size,
      size,
    );
    mark("filtro");
    await go(url + "?status=OPEN");
    await sample(850);
    assert(hit("filtro", "/deals/list"));
    mark("remoto");
    emit({ type: "deal.updated", pipelineId: "p1", stageIds: ["s0", "s1"] });
    await sample(1300);
    assert(hit("remoto", "/board"));
    mark("reconexão");
    emit();
    await sample(2450);
    assert(hit("reconexão", "/events/live") && hit("reconexão", "/board"));
  }
  if (name === "switch") {
    mark("troca");
    await cy("user-menu-trigger").first().click();
    await page.getByRole("menuitem", { name: "Conta B" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    await page.getByText("Conta B", { exact: true }).first().waitFor();
    await sample();
    mark("contatos B");
    await go("/contacts");
    await page.getByText("Restrito B", { exact: true }).first().waitFor();
    await sample(850);
    assert(!(await page.getByText("Pessoa 0", { exact: true }).count()));
    assert(
      requests.some(
        (r) =>
          r.phase === "contatos B" &&
          r.key === "/contacts/list" &&
          r.account === "restricted",
      ),
    );
  }
  if (name === "restricted") {
    assert(
      !requests.some((r) =>
        ["/tags", "/ai/summary", "/chats/summary"].includes(r.key),
      ),
    );
    mark("sem permissão");
    await go("/pipeline/p1");
    const result = await sample(800);
    assert(
      !result.path.startsWith("/pipeline") &&
        !requests.some((r) => r.key.startsWith("/pipeline")),
    );
  }
  if (name.startsWith("cache-")) {
    for (const value of ["hidden", "visible"]) {
      mark(value);
      await page.evaluate((value) => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          get: () => value,
        });
        Object.defineProperty(document, "hidden", {
          configurable: true,
          get: () => value === "hidden",
        });
        document.dispatchEvent(new Event("visibilitychange"));
        window.dispatchEvent(new Event(value === "hidden" ? "blur" : "focus"));
      }, value);
      await sample(700);
    }
    const away = kind === "contacts" ? "/inbox" : "/contacts";
    for (const phase of [
      "saída",
      "quente",
      "segunda saída",
      "16 min",
      "retorno",
    ]) {
      mark(phase);
      if (phase === "16 min") await page.clock.fastForward(16 * 60000);
      else await go(phase.includes("saída") ? away : url);
      await sample(1200, true);
    }
    assert(
      hit(
        "retorno",
        {
          contacts: "/contacts/list",
          inbox: "/chats/list",
          pipeline: "/deals/list",
        }[kind],
      ),
    );
  }
}
