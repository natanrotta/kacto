import { expect, test, type Page } from "@playwright/test";

/** Diagnostics only. Shared CI hosts should not fail tests on clock/heap noise. */
export async function sampleHeap(page: Page) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("HeapProfiler.collectGarbage");
    return (await session.send("Runtime.getHeapUsage")).usedSize;
  } finally {
    await session.detach();
  }
}

export async function reportSample(
  name: string,
  sample: Record<string, unknown>,
) {
  await test.info().attach(name, {
    body: JSON.stringify(sample),
    contentType: "application/json",
  });
  if (process.env.E2E_PRODUCTION === "1")
    console.log(name, JSON.stringify(sample));
}

/** End-to-end cold navigation through the first usable UI, including lazy chunks. */
export async function checkRouteBudget(page: Page, route: string) {
  if (process.env.E2E_PRODUCTION !== "1") return;
  const sample = await page.evaluate(() => ({
    visibleMs: Math.round(performance.now()),
    jsBytes: performance
      .getEntriesByType("resource")
      .filter((entry) => /\.js(?:\?|$)/.test(entry.name))
      .reduce(
        (total, entry) =>
          total + (entry as PerformanceResourceTiming).decodedBodySize,
        0,
      ),
  }));
  await reportSample("route-" + route, sample);
  expect(sample.jsBytes).toBeGreaterThan(0);
  expect(sample.jsBytes).toBeLessThan(4 * 1024 * 1024);
  expect(sample.visibleMs).toBeLessThan(12_000);
}
