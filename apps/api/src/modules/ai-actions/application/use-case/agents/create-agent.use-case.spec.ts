import { MAX_AGENTS_PER_ACCOUNT } from "@kacto/shared-types";
import {
  freshAgent,
  setupAgents,
} from "@modules/ai-actions/test/agents-harness";
import { ErrorCodes } from "@shared/error/error-codes";

describe("CreateAgentUseCase", () => {
  it("creates a dashboard agent with a key from its name", async () => {
    const { create, list } = setupAgents();
    const { agent, responseWebhookSecret } = await create.execute(freshAgent);

    expect(agent).toMatchObject({
      key: "sdr-bot",
      name: "SDR Bot",
      color: 1,
      active: true,
      source: "dashboard",
    });
    expect(responseWebhookSecret).toBeUndefined();
    expect((await list.execute("a")).items).toHaveLength(1);
    expect((await list.execute("b")).items).toHaveLength(0);
  });

  it("keeps how it should work, and says nothing of it in the log", async () => {
    const { create, logger } = setupAgents();
    const instructions = "Never quote a price.";

    const { agent } = await create.execute({ ...freshAgent, instructions });
    expect(agent.instructions).toBe(instructions);
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain(instructions);

    const plain = await create.execute(freshAgent);
    expect(plain.agent.instructions).toBeNull();
  });

  it("can be born with its queue paused, and takes no work until it is on", async () => {
    const { create, agents } = setupAgents();
    const { agent } = await create.execute({
      ...freshAgent,
      startsPaused: true,
    });
    expect(agent).toMatchObject({
      active: true,
      queuePaused: { at: expect.any(String), reason: "manual" },
    });
    expect((await agents.findById("a", agent.id))?.takesWork).toBe(false);
    expect((await create.execute(freshAgent)).agent.queuePaused).toBeNull();
  });

  it("numbers the key when another agent has it", async () => {
    const { create } = setupAgents();
    await create.execute(freshAgent);
    const second = await create.execute(freshAgent);
    const third = await create.execute(freshAgent);

    expect(second.agent.key).toBe("sdr-bot-2");
    expect(third.agent.key).toBe("sdr-bot-3");
  });

  it("returns the webhook secret once and stores it sealed", async () => {
    const { create, agents, cipher } = setupAgents();
    const { agent, responseWebhookSecret } = await create.execute({
      ...freshAgent,
      responseWebhookUrl: "https://bot.example.com/hook",
    });

    expect(responseWebhookSecret).toMatch(/^[0-9a-f]{64}$/);
    const sealed = (await agents.findWebhookDestination("a", agent.id))
      ?.sealedSecret;
    expect(sealed).not.toBe(responseWebhookSecret);
    expect(cipher.open(`agent-webhook:${agent.id}`, sealed ?? "")).toBe(
      responseWebhookSecret,
    );
  });

  it("refuses `direct` on an action that always needs an approval", async () => {
    const { create, list } = setupAgents();

    await expect(
      create.execute({ ...freshAgent, policy: { delete_contacts: "direct" } }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: ErrorCodes.AGENT_POLICY_DIRECT_NOT_ALLOWED,
    });
    expect((await list.execute("a")).items).toHaveLength(0);
  });

  it("refuses a name that gives no key, and an account at its limit", async () => {
    const { create, agents } = setupAgents();
    await expect(
      create.execute({ ...freshAgent, name: "!!!" }),
    ).rejects.toMatchObject({ code: ErrorCodes.AGENT_KEY_INVALID });

    for (let n = 0; n < MAX_AGENTS_PER_ACCOUNT; n += 1) {
      agents.seed({ accountId: "a" });
    }
    await expect(create.execute(freshAgent)).rejects.toMatchObject({
      statusCode: 409,
      code: ErrorCodes.AGENT_LIMIT_REACHED,
    });
  });
});
