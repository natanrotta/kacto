import { givenWork } from "@modules/ai-actions/test/mock-agent-works.repository";
import {
  ACCOUNT,
  agentCall,
  setupActions,
} from "@modules/ai-actions/test/actions-harness";
import { makeAgent } from "@modules/ai-actions/test/agent.factory";
import { setupNotices } from "@modules/ai-actions/test/notices-harness";
import { ErrorCodes } from "@shared/error/error-codes";

describe("GetAiActionUseCase", () => {
  it("an agent reads only what it asked for", async () => {
    const { run, get } = setupActions();
    const { actionId } = await run.execute(agentCall());

    expect(
      await get.execute({ accountId: ACCOUNT, actionId, agentId: "agent-1" }),
    ).toMatchObject({ id: actionId, events: expect.any(Array) });
    await expect(
      get.execute({ accountId: ACCOUNT, actionId, agentId: "agent-2" }),
    ).rejects.toMatchObject({ code: ErrorCodes.AI_ACTION_NOT_FOUND });
  });

  it("continues the history with the same scope after deleting its anchor", async () => {
    const { run, get, actions } = setupActions();
    const { actionId } = await run.execute(agentCall());
    for (let n = 0; n < 22; n++)
      await actions.addEvent(ACCOUNT, actionId, "requested");
    const first = await get.execute({ accountId: ACCOUNT, actionId });
    expect(first.events).toHaveLength(20);
    const cursor = first.eventsNextCursor!;
    const events = actions.events.get(actionId)!;
    actions.events.set(
      actionId,
      events.filter((e) => e.id !== first.events.at(-1)!.id),
    );
    const rest = await get.events(ACCOUNT, actionId, { cursor });
    expect(rest.items.map((e) => e.id)).toEqual(
      events.slice(20).map((e) => e.id),
    );
    expect(rest.meta.nextCursor).toBeNull();
    await expect(
      get.events("other", actionId, { cursor }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect((await get.events("other", actionId, {})).items).toEqual([]);
  });
  it("answers not found for another account", async () => {
    const { run, get } = setupActions();
    const { actionId } = await run.execute(agentCall());

    await expect(
      get.execute({ accountId: "other", actionId }),
    ).rejects.toMatchObject({ code: ErrorCodes.AI_ACTION_NOT_FOUND });
  });

  it("says what approving does, in the account's language (D22)", async () => {
    const { run, get, channel, builder } = await setupNotices();
    const { actionId } = await run.execute(
      agentCall({
        agent: makeAgent({ policy: { send_message: "approval" } }),
      }),
    );
    expect(
      (await get.execute({ accountId: ACCOUNT, actionId })).approvalEffect,
    ).toBe("A mensagem é enviada no chat.");

    channel.language = "en";
    expect(
      (await get.execute({ accountId: ACCOUNT, actionId })).approvalEffect,
    ).toBe(builder.effectOf("send_message", "en"));
    expect(builder.effectOf("send_message", "en")).not.toBe(
      "A mensagem é enviada no chat.",
    );
  });

  it("shows what woke the agent, with the modules of who reads", async () => {
    const { run, get, works } = setupActions();
    works.findById.mockResolvedValue(givenWork("work-1"));
    const { actionId } = await run.execute(
      agentCall({ work: { workId: "work-1", call: "c" } }),
    );
    const read = await get.execute({
      accountId: ACCOUNT,
      actionId,
      modules: ["PIPELINE"],
    });

    expect(read).toMatchObject({
      workId: "work-1",
      work: {
        id: "work-1",
        subject: { type: "deal", id: "deal-1", label: "Ana" },
        eventTypes: ["deal.won"],
        eventCount: 1,
      },
    });
    expect(works.findById).toHaveBeenCalledWith(
      { accountId: ACCOUNT, agentId: "agent-1" },
      "work-1",
      ["PIPELINE"],
    );
  });

  it("has no work when the agent acted on its own", async () => {
    const { run, get, works } = setupActions();
    const { actionId } = await run.execute(agentCall());
    expect(
      (await get.execute({ accountId: ACCOUNT, actionId })).work,
    ).toBeNull();
    expect(works.findById).not.toHaveBeenCalled();
  });
});
