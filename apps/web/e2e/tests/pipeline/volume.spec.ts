import { checkRouteBudget, reportSample } from "../../fixtures/metrics";
import { test, expect } from "../../fixtures/auth.fixture";
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
} from "../../fixtures/constants";
import { apiClient, createPipelineOperator } from "../../fixtures/api-client";
import { retireTestPipeline } from "../../fixtures/pipeline";
import type { PipelineDetailDTO } from "@kacto/shared-types";

for (const size of [3, 10, 20]) {
  test(`moving one of ${size * 30} cards reads only the two affected columns`, async ({
    page,
  }) => {
    const stages = Array.from({ length: size }, (_, position) => ({
      id: "s" + position,
      name: "Etapa " + position,
      pipelineId: "p1",
      position,
      kind:
        position === 0 ? "ENTRY" : position === size - 1 ? "EXIT" : "CUSTOM",
      color: "blue",
      dealCount: 30,
    }));
    const pipeline = { id: "p1", groupId: "g1", name: "Inbound", position: 0 };
    const group = {
      id: "g1",
      name: "Geral",
      color: "gray",
      emoji: "🚀",
      isDefault: true,
      position: 0,
    };
    const cards = stages.flatMap((stage) =>
      Array.from({ length: 30 }, (_, i) => {
        const id = stage.id + "d" + i;
        return {
          id,
          pipelineId: "p1",
          stageId: stage.id,
          status: "OPEN",
          createdAt: new Date().toISOString(),
          stageEnteredAt: new Date().toISOString(),
          contact: {
            id,
            name: "Cliente " + id,
            email: null,
            phone: null,
            avatarRef: null,
          },
          dealTags: [],
          contactTags: [],
          assignee: null,
          valueCents: null,
          lostReason: null,
          closedAt: null,
        };
      }),
    );
    const reads: string[] = [];
    const root = "**/api/pipeline";
    const json = (data: unknown) => ({ json: { ok: true, data } });
    await page.route(root + "/groups", (route) =>
      route.fulfill(
        json([
          {
            ...group,
            pipelines: [
              { ...pipeline, stageCount: size, dealCount: cards.length },
            ],
          },
        ]),
      ),
    );
    await page.route(root + "/pipelines/p1", (route) =>
      route.fulfill(json({ pipeline, group, stages })),
    );
    await page.route(root + "/pipelines/p1/board", (route) =>
      route.fulfill(
        json({
          stages: stages.map(({ id }) => ({
            stageId: id,
            count: cards.filter((c) => c.stageId === id).length,
          })),
          total: cards.length,
          open: cards.length,
          won: 0,
          lost: 0,
        }),
      ),
    );
    await page.route(root + "/pipelines/p1/deals/list", (route) => {
      const { stageId } = route.request().postDataJSON();
      reads.push(stageId);
      return route.fulfill(
        json({
          deals: cards.filter((c) => c.stageId === stageId),
          nextCursor: null,
        }),
      );
    });
    await page.route(root + "/deals/s0d0/move", (route) => {
      const move = route.request().postDataJSON();
      const [card] = cards.splice(0, 1);
      card.stageId = move.stageId;
      const after = cards.findIndex((c) => c.id === move.afterId);
      cards.splice(after < 0 ? cards.length : after, 0, card);
      return route.fulfill(json(card));
    });
    await page.goto("/pipeline/p1");
    const lists = page.locator("[data-stage-list]");
    // Desktop Chrome at 1280px shows four columns and preloads one.
    await expect(lists).toHaveCount(size);
    await expect(
      lists.filter({ has: page.getByTestId("pipeline-deal-drag") }),
    ).toHaveCount(Math.min(size, 5));
    const initialReads = reads.length;
    await checkRouteBudget(page, "pipeline");
    expect(initialReads).toBeLessThanOrEqual(5);
    const mounted = await page.getByTestId("pipeline-deal-drag").count();
    expect(mounted).toBeLessThan(cards.length / 2);
    reads.length = 0;
    const target = lists.nth(1);
    // Drop into a scrolled list. Offscreen rows still count toward the index.
    await target.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const last = target.locator('[data-deal-id="s1d29"]');
    await expect(last).toBeInViewport();
    const box = (await last.boundingBox())!;
    await lists.first().getByTestId("pipeline-deal-drag").first().hover();
    await page.evaluate(() => {
      const frames: number[] = [];
      let last = performance.now();
      let handle = 0;
      const tick = (now: number) => {
        if (now > last) frames.push(now - last);
        last = now;
        handle = requestAnimationFrame(tick);
      };
      handle = requestAnimationFrame(tick);
      document.addEventListener(
        "mouseup",
        () => {
          cancelAnimationFrame(handle);
          document.body.dataset.frames = JSON.stringify(frames);
        },
        { once: true },
      );
    });
    await page.mouse.down();
    await page.mouse.move(box.x + 35, box.y + box.height * 0.8, { steps: 12 });
    await expect(target.getByTestId("pipeline-drop-shadow")).toBeAttached();
    const move = page.waitForRequest(root + "/deals/s0d0/move");
    await page.mouse.up();
    const body = (await move).postDataJSON();
    expect(body.stageId).toBe("s1");
    expect(Number(body.beforeId.split("d")[1])).toBeGreaterThan(20);
    await expect.poll(() => reads.length).toBeGreaterThanOrEqual(2);
    expect(reads.sort()).toEqual(["s0", "s1"]);
    await expect(target.locator('[data-deal-id="s0d0"]')).toBeAttached();
    const frames = await page.evaluate(() =>
      JSON.parse(document.body.dataset.frames ?? "[]"),
    );
    await reportSample("pipeline-volume", {
      size,
      mounted,
      initialReads,
      reads,
      frames,
    });
    if (size > 5) {
      const board = page.getByTestId("pipeline-board");
      await board.evaluate((el) => {
        el.scrollLeft = el.scrollWidth;
      });
      await expect(
        lists.last().getByTestId("pipeline-deal-drag").first(),
      ).toBeInViewport();
      await board.evaluate((el) => {
        el.scrollLeft = 0;
      });
      await expect(last).toBeInViewport();
    }
  });
}

test("two operators converge through the API and live stream after a drop", async ({
  page,
  browser,
  baseURL,
}) => {
  const { token, csrfToken } = await createPipelineOperator();
  const context = await browser.newContext({ baseURL });
  await context.addCookies([
    {
      name: ACCESS_TOKEN_COOKIE,
      value: token,
      url: baseURL!,
      httpOnly: true,
      sameSite: "Lax",
    },
    {
      name: CSRF_TOKEN_COOKIE,
      value: csrfToken,
      url: baseURL!,
      sameSite: "Lax",
    },
  ]);
  const name = "Volume " + Date.now();
  const { pipeline } = await apiClient.post<PipelineDetailDTO>(
    "/pipeline/pipelines",
    { name },
  );
  const path = "/pipeline/pipelines/" + pipeline.id;
  const other = await context.newPage();
  let contactId: string | undefined;
  try {
    const { stages } = await apiClient.put<PipelineDetailDTO>(
      path + "/stages",
      {
        stages: [
          { name: "Proposta", color: "blue" },
          { name: "Revisão", color: "blue" },
        ],
      },
    );
    const contact = await apiClient.post<{ id: string }>("/contacts", {
      name,
      email: "volume" + Date.now() + "@example.com",
    });
    contactId = contact.id;
    await apiClient.post(path + "/deals", { contactId, stageId: stages[0].id });
    for (const tab of [page, other]) {
      await tab.goto("/pipeline/" + pipeline.id);
      await expect(tab.getByTestId("pipeline-deal-drag")).toBeVisible();
      // The last column loads via IntersectionObserver. Wait for its empty
      // state before counting the reads triggered by the remote move.
      await expect(tab.locator("[data-stage-list]").last()).toContainText(/\S/);
    }
    const reads: string[] = [];
    other.on("request", (req) => {
      if (req.url().endsWith(path + "/deals/list"))
        reads.push(req.postDataJSON().stageId);
    });
    await page.getByTestId("pipeline-deal-drag").hover();
    const box = (await page
      .getByTestId("pipeline-stage")
      .nth(1)
      .boundingBox())!;
    await page.mouse.down();
    await page.mouse.move(box.x + 65, box.y + 100, { steps: 10 });
    await page.mouse.up();
    for (const tab of [page, other]) {
      await expect(
        tab
          .getByTestId("pipeline-stage")
          .nth(1)
          .getByTestId("pipeline-deal-drag"),
      ).toBeVisible({ timeout: 10000 });
    }
    expect(reads.sort()).toEqual([stages[0].id, stages[1].id].sort());
  } finally {
    await context.close();
    if (contactId) await apiClient.delete("/contacts/" + contactId);
    await retireTestPipeline(path);
  }
});
