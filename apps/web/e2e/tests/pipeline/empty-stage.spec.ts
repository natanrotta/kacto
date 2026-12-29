import type { Page } from "@playwright/test";
import { test, expect } from "../../fixtures/auth.fixture";

async function emptyStage(page: Page) {
  const pipeline = { id: "p1", groupId: "g1", name: "Inbound", position: 0 };
  const group = {
    id: "g1",
    name: "Geral",
    color: "gray",
    emoji: "🚀",
    isDefault: true,
    position: 0,
  };
  const stages = ["Base", "Proposta", "Concluído"].map((name, position) => ({
    id: "s" + position,
    name,
    pipelineId: pipeline.id,
    kind: ["ENTRY", "CUSTOM", "EXIT"][position],
    position,
    color: "blue",
    dealCount: position === 0 ? 1 : 0,
  }));
  const deal = {
    id: "d1",
    pipelineId: pipeline.id,
    stageId: "s0",
    status: "OPEN",
    createdAt: new Date().toISOString(),
    stageEnteredAt: new Date().toISOString(),
    contact: {
      id: "c1",
      name: "Ana Souza",
      email: null,
      phone: null,
      avatarRef: null,
    },
    contactTags: [],
    dealTags: [],
    assignee: null,
    valueCents: null,
    lostReason: null,
    closedAt: null,
  };
  const root = "**/api/pipeline";
  await page.route(root + "/groups", (route) =>
    route.fulfill({
      json: {
        ok: true,
        data: [
          {
            ...group,
            pipelines: [{ ...pipeline, stageCount: 3, dealCount: 1 }],
          },
        ],
      },
    }),
  );
  await page.route(root + "/pipelines/p1", (route) =>
    route.fulfill({
      json: { ok: true, data: { pipeline, group, stages } },
    }),
  );
  await page.route(root + "/pipelines/p1/board", (route) =>
    route.fulfill({
      json: {
        ok: true,
        data: {
          stages: stages.map(({ id }) => ({
            stageId: id,
            count: Number(id === deal.stageId),
          })),
          total: 1,
          open: 1,
          won: 0,
          lost: 0,
        },
      },
    }),
  );
  await page.route(root + "/pipelines/p1/deals/list", (route) =>
    route.fulfill({
      json: {
        ok: true,
        data: {
          deals:
            route.request().postDataJSON().stageId === deal.stageId
              ? [deal]
              : [],
          nextCursor: null,
        },
      },
    }),
  );
  await page.route(root + "/deals/d1/move", (route) => {
    deal.stageId = route.request().postDataJSON().stageId;
    return route.fulfill({ json: { ok: true, data: deal } });
  });

  await page.goto("/pipeline/p1");
  const card = page.getByTestId("pipeline-deal-drag");
  const target = page.getByTestId("pipeline-stage").nth(1);
  await expect(card).toBeVisible();
  return { card, target };
}

test("drops into an empty stage near its edge and at the bottom", async ({
  page,
}) => {
  const { card, target } = await emptyStage(page);
  await card.hover();
  await page.mouse.down();
  // Cross the sensor's activation distance before entering the next stage.
  const bounds = (await target.boundingBox())!;
  await page.mouse.move(bounds.x + 12, bounds.y + 76, { steps: 12 });
  const shadow = target.getByTestId("pipeline-drop-shadow");
  await expect(shadow).toBeVisible();
  await page.mouse.move(bounds.x + 150, bounds.y + bounds.height - 20, {
    steps: 8,
  });
  await expect(shadow).toBeVisible();
  const move = page.waitForRequest("**/api/pipeline/deals/d1/move");
  await page.mouse.up();
  expect((await move).postDataJSON()).toEqual({ stageId: "s1" });
  await expect(target.getByTestId("pipeline-deal-drag")).toBeVisible();
});

test("moves a focused card to the empty column with the keyboard", async ({
  page,
}) => {
  const { card, target } = await emptyStage(page);
  await card.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await expect(target.getByTestId("pipeline-drop-shadow")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(target.getByTestId("pipeline-deal-drag")).toBeVisible();
});

test("drops by touch into an empty stage", async ({ page }) => {
  const { card, target } = await emptyStage(page);
  const source = (await card.boundingBox())!;
  const dest = (await target.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: source.x + 85, y: source.y + 30 }],
  });
  // The sensor distinguishes a long press (200 ms) from a scroll.
  await page.waitForTimeout(250);
  for (const x of [source.x + 110, dest.x + 110]) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: dest.y + 180 }],
    });
  }
  await expect(target.getByTestId("pipeline-drop-shadow")).toBeVisible();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(target.getByTestId("pipeline-deal-drag")).toBeVisible();
});
