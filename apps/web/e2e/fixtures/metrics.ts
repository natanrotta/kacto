import { test, type Page } from "@playwright/test";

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
