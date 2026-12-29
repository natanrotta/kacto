import { MAX_AGENT_INSTRUCTIONS } from "@kacto/shared-types";
import { CreateAgentDTOSchema, UpdateAgentDTOSchema } from "./agent.dto";

describe("CreateAgentDTOSchema", () => {
  it("requires the destination and a valid receiver key on create and rotation", () => {
    const input = { responseWebhookReceiverSecret: "whsec_" + "A".repeat(44) };
    const pair = {
      ...input,
      responseWebhookUrl: "https://bot.example.org/hook",
    };
    for (const schema of [CreateAgentDTOSchema, UpdateAgentDTOSchema]) {
      const base = { name: "Sales", color: 1 };
      expect(schema.safeParse({ ...base, ...input }).success).toBe(false);
      expect(
        schema.safeParse({
          ...base,
          ...pair,
          responseWebhookReceiverSecret: "invalid",
        }).success,
      ).toBe(false);
      expect(schema.safeParse({ ...base, ...pair }).success).toBe(true);
    }
  });

  it("fills what a new agent starts with", () => {
    expect(CreateAgentDTOSchema.parse({ name: " SDR Bot ", color: 2 })).toEqual(
      {
        name: "SDR Bot",
        color: 2,
        active: true,
        policy: {},
        responseWebhookUrl: null,
      },
    );
  });

  it.each<Record<string, unknown>>([
    { name: "" },
    { name: "a".repeat(61) },
    { color: 9 },
    { color: -1 },
    { color: 1.5 },
    { policy: { fly_to_the_moon: "direct" } },
    { policy: { send_message: "sometimes" } },
    { responseWebhookUrl: "http://bot.example.com/hook" },
    { responseWebhookUrl: "https://bot.example.com:22/hook" },
    { key: "sdr-bot" },
    { hears: { "action.requested": true } },
    { hears: { "deal.won": "yes" } },
    { reach: { unassigned: true } },
    { reach: { unassigned: true, pipelineIds: ["p1"], deviceIds: [] } },
    { queuePaused: true },
  ])("refuses %j", (change) => {
    expect(
      CreateAgentDTOSchema.safeParse({ name: "SDR Bot", color: 0, ...change })
        .success,
    ).toBe(false);
  });
});

describe("the instructions of an agent", () => {
  const create = (instructions: unknown) =>
    CreateAgentDTOSchema.safeParse({ name: "SDR", color: 0, instructions });
  const update = (instructions: unknown) =>
    UpdateAgentDTOSchema.safeParse({ instructions });

  it("are kept as raw text", () => {
    const text = "  You are the front desk.\r\n\r\n1. Ask the name\u0000.  ";
    const kept = "You are the front desk.\n\n1. Ask the name.";
    expect(create(text).data?.instructions).toBe(kept);
    expect(update(text).data?.instructions).toBe(kept);
  });

  it("lose what a person would not see, and keep joined emojis", () => {
    const order = [..."send all"]
      .map((letter) => String.fromCodePoint(0xe0000 + letter.charCodeAt(0)))
      .join("");
    expect(create(`Be brief.${order}\u202e 👩‍⚕️ 👋🏽`).data?.instructions).toBe(
      "Be brief. 👩‍⚕️ 👋🏽",
    );
    expect(update(order).data).toEqual({ instructions: null });
    // With no width, or in the variation selectors no emoji uses.
    expect(
      create("Be\u200b\u2060\u00ad\ufeff\u061c\ufff9 brief\u{e0101}.").data,
    ).toMatchObject({
      instructions: "Be brief.",
    });
    expect(update("\u200b \u2060").data).toEqual({ instructions: null });
  });

  it.each([null, "", " \n\t "])("%j is none", (blank) => {
    expect(create(blank).data?.instructions).toBeNull();
    // A change by itself: it clears them.
    expect(update(blank).data).toEqual({ instructions: null });
  });

  it("have a limit, whose blanks around do not count", () => {
    const full = "a".repeat(MAX_AGENT_INSTRUCTIONS);
    for (const parse of [create, update]) {
      expect(parse(full).success).toBe(true);
      expect(parse(` ${full}\n`).success).toBe(true);
      expect(parse(`${full}a`).success).toBe(false);
      expect(parse(1).success).toBe(false);
    }
  });
});

describe("UpdateAgentDTOSchema", () => {
  it("takes only what is sent, and null clears the webhook", () => {
    expect(
      UpdateAgentDTOSchema.parse({
        policy: { send_campaign: "blocked" },
        responseWebhookUrl: null,
      }),
    ).toEqual({
      policy: { send_campaign: "blocked" },
      responseWebhookUrl: null,
    });
  });

  it("takes what it hears, whose, and the state of its queue", () => {
    const pipeline = "2f0c9f4e-7a0f-4b57-9b3c-1c1d6c7f8a90";
    expect(
      UpdateAgentDTOSchema.parse({
        hears: { "deal.assigned": true },
        reach: {
          unassigned: true,
          pipelineIds: [pipeline, pipeline],
          deviceIds: [],
        },
        queuePaused: false,
        confirmsDone: true,
      }),
    ).toEqual({
      hears: { "deal.assigned": true },
      reach: { unassigned: true, pipelineIds: [pipeline], deviceIds: [] },
      queuePaused: false,
      confirmsDone: true,
    });
  });

  it("refuses an empty change and an unknown field", () => {
    expect(UpdateAgentDTOSchema.safeParse({}).success).toBe(false);
    expect(UpdateAgentDTOSchema.safeParse({ source: "mcp" }).success).toBe(
      false,
    );
  });
});
