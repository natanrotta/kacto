import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
process.env.VITE_HTTPS = "false";
process.env.VITE_API_URL = "/api";
const vite = await createServer({
  root,
  cacheDir: "node_modules/.vite-foundation",
  server: {
    host: "127.0.0.1",
    port: 43113,
    strictPort: false,
    open: false,
    hmr: false,
  },
});
const browser = await chromium.launch();
const calls = new Map();
const errors = [];
try {
  await vite.listen();
  const origin = "http://127.0.0.1:" + vite.httpServer.address().port;
  const html = await vite.transformIndexHtml(
    "/index.html",
    '<html><head></head><body><div id="root"></div><script type="module" src="/scripts/foundation/probe.mjs"></script></body></html>',
  );
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message.slice(0, 160));
  });
  page.on("response", (res) => {
    if (res.status() >= 400)
      console.error(res.status(), new URL(res.url()).pathname);
  });
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (req.resourceType() === "document")
      return route.fulfill({ body: html, contentType: "text/html" });
    if (!url.pathname.startsWith("/api/")) return route.continue();
    const args = {
      ...Object.fromEntries(url.searchParams),
      ...(req.postData() ? req.postDataJSON() : {}),
    };
    const limit = Number(args.limit);
    const path = url.pathname + (limit === 1 ? "?single" : "");
    const batch = calls.get(path) ?? [];
    batch.push(args);
    calls.set(path, batch);
    const n = batch.length;
    const size = n === 3 ? 1 : 20;
    const items = Array.from({ length: size }, (_, i) => ({
      id: String((n - 1) * 20 + i),
      status: "ready",
    }));
    const nextCursor = n < 3 ? "page-" + n : null;
    const data =
      limit === 1
        ? { items: [{ id: "handoff" }], nextCursor: null }
        : path.endsWith("/knowledge-files")
          ? {
              data: items,
              meta: {
                page: Number(args.page),
                limit: 25,
                total: 41,
                totalPages: 2,
              },
            }
          : {
              items,
              events: items,
              imports: items,
              deals: items,
              recipients: items,
              members: items,
              invitations: [],
              nextCursor,
              nextAfter: n < 3 ? 20 * n : null,
              next: n < 3 ? { member: nextCursor } : null,
            };
    return route.fulfill({ json: { ok: true, data } });
  });
  await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => window.batch || false, null, {
    timeout: 90000,
  });
  for (let round = 1; round <= 3; round++) {
    await page.waitForFunction(
      (n) =>
        window.batch.queries.every(
          (q) => q.isSuccess && q.data.pages.length === n && !q.isFetching,
        ),
      round,
      { timeout: 15000 },
    );
    const state = await page.evaluate(() =>
      window.batch.queries.map((q) => q.hasNextPage),
    );
    assert.deepEqual(state, Array(9).fill(round < 3));
    if (round < 3)
      await page.evaluate(async () => {
        await Promise.all(window.batch.queries.map((q) => q.fetchNextPage()));
      });
  }
  await page.waitForFunction(
    () =>
      window.batch.knowledge.files.data?.page === 1 &&
      window.batch.handoff?.id === "handoff",
  );
  await page.evaluate(() => window.batch.knowledge.setPage(2));
  await page.waitForFunction(
    () => window.batch.knowledge.files.data?.page === 2,
  );
  assert.equal(calls.size, 11);
  for (const [path, batch] of calls) {
    if (path.endsWith("?single")) {
      assert.equal(batch.length, 1);
      assert.equal(batch[0].limit, 1);
      continue;
    }
    if (path.endsWith("/knowledge-files")) {
      assert.deepEqual(
        batch.map((b) => Number(b.page)),
        [1, 2],
      );
      continue;
    }
    assert.equal(batch.length, 3, path);
    for (const [index, b] of batch.entries()) {
      if (path.endsWith("/deals")) assert.equal(b.paged, "1");
      else assert.equal(Number(b.limit), 20, path);
      if (path.endsWith("/events")) assert.equal(Number(b.after), index * 20);
      else
        assert.equal(
          b.member ?? b.cursor,
          index ? "page-" + index : undefined,
          path,
        );
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "9 infinite queries, numbered Knowledge and single handoff passed",
  );
} finally {
  for (const [path, batch] of calls) console.log(path, JSON.stringify(batch));
  await browser.close();
  await vite.close();
}
