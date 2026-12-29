import { cases } from "./cases.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { fixtures } from "./fixtures.mjs";
import { exercise } from "./actions.mjs";

const web = fileURLToPath(new URL("../../", import.meta.url));
const build = path.join(web, "dist");
const out =
  process.env.FOUNDATION_OUT ||
  path.resolve(web, "../../roadmaps/fundacao-web/execucao");
for (const dir of ["visual", "amostras"])
  fs.mkdirSync(path.join(out, dir), { recursive: true });
const routes = {
  contacts: "/contacts",
  inbox: "/inbox",
  pipeline: "/pipeline/p1",
  styleguide: "/dev/styleguide/acoes/buttons",
};
const targets = {
  contacts: "data-table-row",
  inbox: "chat-list-row",
  pipeline: "pipeline-deal-drag",
};
const requested = process.argv.slice(2);
const names = requested.length ? requested : [...cases, "visual"];
const count = Number(process.env.REPEAT || 3);
assert(Number.isInteger(count) && count > 0);
assert(names.every((n) => cases.includes(n) || n === "visual"));
const browser = await chromium.launch();
let stream;
const server = http.createServer((req, res) => {
  if (!req.url.startsWith("/api/events/live")) {
    res.writeHead(404).end();
    return;
  }
  stream = res;
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
  });
  res.write("event: ready\ndata: {}\n\n");
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
let vite;
async function devServer() {
  if (!vite) {
    process.env.VITE_API_PROXY_TARGET = base;
    process.env.VITE_HTTPS = "false";
    const { createServer } = await import("vite");
    vite = await createServer({
      root: web,
      cacheDir: "node_modules/.vite-foundation",
      server: {
        host: "127.0.0.1",
        open: false,
        hmr: false,
        port: 43107,
        strictPort: false,
      },
    });
    await vite.listen();
  }
  return "http://127.0.0.1:" + vite.httpServer.address().port;
}
async function run(name, round, theme, mobile) {
  const visual = Boolean(theme);
  const language = visual ? process.env.VISUAL_LANG || "pt-BR" : "pt-BR";
  assert(["pt-BR", "en", "es"].includes(language));
  const kind =
    name.split("-").find((k) => routes[k]) ??
    ({ picker: "pipeline", volume: "inbox" }[name] || "contacts");
  const url = routes[kind] + (name === "url" ? "?tag=tg1&match=all" : "");
  const dev = kind === "styleguide";
  const origin = dev ? await devServer() : base;
  const { state, reply, size } = fixtures(name);
  const page = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1280, height: 720 },
    serviceWorkers: "block",
    locale: language,
    colorScheme: theme || "light",
    reducedMotion: visual ? "reduce" : "no-preference",
  });
  const session = await page.context().newCDPSession(page);
  const requests = [],
    errors = [],
    js = [],
    steps = [],
    extra = {};
  let phase = "entrada",
    prev = 0,
    last = 0,
    commits = 0;
  const cy = (k) => page.locator('[data-cy="' + k + '"]');
  const wait = (ms) => page.waitForTimeout(ms);
  const mark = (label) => {
    phase = label;
    if (process.env.FOUNDATION_TRACE) console.log(name, label);
  };
  const go = (route) =>
    page.evaluate((route) => {
      history.pushState({}, "", route);
      dispatchEvent(new PopStateEvent("popstate"));
    }, route);
  const sample = async (ms = 400, gc = false) => {
    await wait(ms);
    const dom = await page.evaluate(() => {
      const count = (k) =>
        document.querySelectorAll('[data-cy="' + k + '"]').length;
      return {
        path: location.pathname + location.search,
        nodes: document.querySelectorAll("*").length,
        contacts: count("data-table-row"),
        chats: count("chat-list-row"),
        messages: count("chat-row"),
        cards: count("pipeline-deal-drag"),
        tags: document.querySelectorAll("[role=group] input[type=checkbox]")
          .length,
        options: document.querySelectorAll("[role=listbox] [role=option]")
          .length,
        commits: window.commits,
      };
    });
    if (gc) {
      await session.send("HeapProfiler.collectGarbage");
      dom.heap = (await session.send("Runtime.getHeapUsage")).usedSize;
    }
    const batch = requests.slice(prev);
    steps.push({
      phase,
      ...dom,
      // Selecting an account navigates to a new document and resets the React counter.
      deltaCommits: phase === "troca" ? dom.commits : dom.commits - commits,
      requests: batch.length,
      bytes: batch.reduce((n, r) => n + r.bytes, 0),
      files: js.length - last,
      js: js.slice(last).reduce((n, r) => n + r.bytes, 0),
    });
    commits = dom.commits;
    prev = requests.length;
    last = js.length;
    return dom;
  };
  try {
    page.setDefaultTimeout(5500);
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await page.route("**/*", async (route) => {
      const req = route.request(),
        u = new URL(req.url()),
        f = u.pathname;
      if (u.origin !== origin) return route.fulfill({ body: "" });
      if (!f.startsWith("/api/")) {
        if (dev) return route.continue();
        const file = path.join(
          build,
          req.resourceType() === "document" ? "index.html" : f,
        );
        if (!file.startsWith(build + path.sep) || !fs.existsSync(file))
          return route.abort();
        if (f.endsWith(".js"))
          js.push({ phase, f, bytes: fs.statSync(file).size });
        return route.fulfill({ path: file });
      }
      const key = f.slice(4),
        body = req.postData() ? req.postDataJSON() : {};
      const args = { ...Object.fromEntries(u.searchParams), ...body };
      const row = {
        phase,
        key,
        method: req.method(),
        account: req.headers()["x-account-id"],
        args,
        bytes: 0,
      };
      requests.push(row);
      if (key === "/events/live") return route.continue();
      if (name.startsWith("latency-"))
        await new Promise((resolve) => setTimeout(resolve, 120));
      const data = reply(key, body, u.searchParams);
      if (data === undefined) {
        errors.push("Sem fixture " + key);
        return route.fulfill({ status: 404, json: { ok: false } });
      }
      if (visual && key === "/auth/me") data.language = language;
      const json = { ok: true, data };
      row.bytes = Buffer.byteLength(JSON.stringify(json));
      return route.fulfill({ json });
    });
    if (name.startsWith("cache-")) await page.clock.install();
    await page.addInitScript(
      ({ theme, save }) => {
        if (theme) localStorage.setItem("kacto-color-mode", theme);
        if (save)
          Object.defineProperty(navigator, "connection", {
            value: { saveData: true },
          });
        window.commits = 0;
        window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
          supportsFiber: true,
          inject: () => 1,
          onCommitFiberRoot: () => window.commits++,
          onCommitFiberUnmount() {},
          checkDCE() {},
        };
      },
      { theme, save: name.startsWith("economy-") },
    );
    const start = performance.now();
    await page.goto(origin + url, {
      waitUntil: "domcontentloaded",
      ...(dev ? { timeout: 90000 } : {}),
    });
    const target = dev
      ? page.getByText("Button", { exact: true }).first()
      : cy(targets[kind]).first();
    await target.waitFor({ timeout: dev ? 30000 : 12000 });
    if (!dev) await target.click({ trial: true, timeout: 5000 });
    extra.ms = Math.round(performance.now() - start);
    if (visual) {
      await wait(1200);
      const id = [
        name,
        theme,
        mobile ? "mobile" : "desktop",
        language === "pt-BR" ? "" : language,
      ]
        .filter(Boolean)
        .join("-");
      await expect(page.locator("html")).toHaveAttribute("lang", language);
      if (kind === "contacts")
        await expect(cy("contacts-new")).toHaveText(
          { "pt-BR": "Novo contato", en: "New contact", es: "Nuevo contacto" }[
            language
          ],
        );
      const accessibility = await page
        .locator("body")
        .ariaSnapshot({ timeout: 3000 });
      assert(accessibility.length > 0);
      fs.writeFileSync(
        path.join(out, "visual", id + ".aria.txt"),
        accessibility + "\n",
      );
      await page.screenshot({
        path: path.join(out, "visual", id + ".png"),
        animations: "disabled",
      });
      await page.keyboard.press("Tab");
      extra.keyboard = await page.evaluate(() => {
        const a = document.activeElement;
        return {
          theme: document.documentElement.className,
          reduce: matchMedia("(prefers-reduced-motion: reduce)").matches,
          overflow: document.documentElement.scrollWidth - innerWidth,
          tag: a.tagName,
          focus: a.matches(":focus-visible"),
          name:
            a.getAttribute("aria-label") ||
            a.getAttribute("data-cy") ||
            a.textContent.slice(0, 35),
        };
      });
      assert(extra.keyboard.theme.includes(theme) && extra.keyboard.reduce);
      assert.notEqual(extra.keyboard.tag, "BODY");
      assert(extra.keyboard.focus);
      for (const req of requests) {
        if (
          [
            "/contacts/list",
            "/chats/list",
            "/tags/page",
            "/email-marketing/campaigns/options",
          ].includes(req.key) ||
          req.key.endsWith("/deals/list") ||
          req.key.endsWith("/chats/messages")
        ) {
          if (
            !req.args.ids &&
            !req.args.chatIds &&
            !req.args.around &&
            Number(req.args.limit) !== 1
          )
            assert.equal(Number(req.args.limit), 20, req.key);
        }
      }
      if (dev)
        assert.equal(
          requests.filter((r) => r.key === "/auth/me").length,
          1,
          "one session probe per mount",
        );
      if (kind === "pipeline" && mobile) {
        extra.keyboard.pageScroll = await page.evaluate(() => {
          const x = window.scrollX;
          window.scrollTo(400, 0);
          const scrolled = window.scrollX;
          window.scrollTo(x, 0);
          return scrolled;
        });
      }
      if (kind === "pipeline" && mobile)
        assert.equal(
          extra.keyboard.pageScroll,
          0,
          "only the board may scroll horizontally",
        );
      if (dev || kind === "contacts") {
        const button = (label) =>
          page.getByRole("button", { name: label, exact: true }).first();
        if (dev && !mobile)
          await page.goto(origin + "/dev/styleguide/sobreposicoes/overlays", {
            waitUntil: "domcontentloaded",
            timeout: 45000,
          });
        const trigger = dev
          ? button(mobile ? "Biblioteca" : "Abrir modal")
          : cy("contacts-tags-filter");
        await trigger.waitFor({ timeout: 30000 });
        const overlay = dev
          ? page.getByRole("dialog").first()
          : page.getByRole("group", { name: /etiquetas|tags/i }).first();
        await trigger.focus();
        await trigger.press("Enter");
        await expect(overlay).toBeVisible({ timeout: 10000 });
        await page.keyboard.press("Escape");
        await expect(overlay).toBeHidden({ timeout: 10000 });
        await expect(trigger).toBeFocused({ timeout: 5000 });
        extra.keyboard.returnFocus = true;
      }
      assert.deepEqual(errors, []);
      fs.writeFileSync(
        path.join(out, "visual", id + ".json"),
        JSON.stringify(extra.keyboard, null, 2) + "\n",
      );
      console.log(id, extra.keyboard);
      return;
    }
    await sample(0);
    mark("estável");
    await sample(2500, true);
    await exercise({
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
      emit: (event) => {
        assert(stream && !stream.writableEnded);
        if (event) stream.write("data: " + JSON.stringify(event) + "\n\n");
        else stream.end();
      },
    });
    for (const req of requests) {
      if (
        [
          "/contacts/list",
          "/chats/list",
          "/tags/page",
          "/email-marketing/campaigns/options",
        ].includes(req.key) ||
        req.key.endsWith("/deals/list") ||
        req.key.endsWith("/chats/messages")
      ) {
        if (
          !req.args.ids &&
          !req.args.chatIds &&
          !req.args.around &&
          Number(req.args.limit) !== 1
        )
          assert.equal(Number(req.args.limit), 20, req.key);
      }
    }
    assert.deepEqual(errors, []);
    assert(steps[1].commits > 0);
    const result = {
      name,
      round,
      url,
      browser: browser.version(),
      version: JSON.parse(fs.readFileSync(path.join(build, "version.json"))),
      steps,
      requests,
      js,
      extra,
    };
    fs.writeFileSync(
      path.join(out, "amostras", name + "-" + round + ".json"),
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(
      name,
      round,
      steps.map((s) => s.phase + "=" + s.requests).join(" "),
      extra.ms + "ms",
    );
  } catch (e) {
    console.error(
      name,
      phase,
      String(e).slice(0, 540),
      e.stack
        ?.split("\n")
        .filter((t) => t.includes("mjs:"))
        .slice(0, 2),
      errors.slice(0, 5),
      requests.slice(-6).map((r) => r.key),
      steps.at(-1),
      (
        await page
          .locator("body")
          .innerText({ timeout: 1500 })
          .catch(() => "")
      ).slice(-280),
    );
    process.exitCode = 1;
  } finally {
    await page.close();
  }
}
try {
  for (let i = 1; i <= count; i++)
    for (const name of names) if (name !== "visual") await run(name, i);
  if (names.includes("visual"))
    for (const n of Object.keys(routes).filter(
      (key) =>
        !process.env.VISUAL_ONLY ||
        process.env.VISUAL_ONLY.split(",").includes(key),
    ))
      for (const theme of ["light", "dark"])
        for (const mobile of [false, true]) await run(n, 1, theme, mobile);
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
  await vite?.close();
}
