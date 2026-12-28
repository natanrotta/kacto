import { MAX_AGENTS_PER_ACCOUNT } from "@pingo/shared-types";
import type { InMemoryTagsRepository } from "@modules/contacts/test/in-memory-tags.repository";
import { InMemoryMarketplaceApplicationsRepository } from "@modules/marketplace/test/in-memory-marketplace-applications.repository";
import { modelContents } from "@modules/marketplace/test/model-contents.factory";
import { seatOf } from "@modules/marketplace/test/seat";
import { ErrorCodes, ForbiddenError } from "@shared/error";
import { mockLoggerProvider } from "@test/mocks";
import { ApplyMarketplaceModelUseCase } from "./apply-marketplace-model.use-case";

describe("ApplyMarketplaceModelUseCase", () => {
  let world: ReturnType<typeof modelContents>;
  let tags: InMemoryTagsRepository;
  let applications: InMemoryMarketplaceApplicationsRepository;
  let apply: ApplyMarketplaceModelUseCase;
  const input = {
    accountId: "a-1",
    userId: "u-1",
    seat: seatOf(["TAGS"]),
    key: "tags-temperatura",
    requestId: "r-1",
  };
  const stored = () =>
    [...tags.rows.values()].map(({ label, color }) => [label, color]);

  beforeEach(() => {
    world = modelContents();
    tags = world.tags;
    applications = new InMemoryMarketplaceApplicationsRepository();
    apply = new ApplyMarketplaceModelUseCase(
      applications,
      world.contents,
      mockLoggerProvider(),
    );
  });

  it("creates the tags with the colors of the model", async () => {
    const { modelKey, parts } = await apply.execute(input);
    expect(modelKey).toBe("tags-temperatura");
    expect(stored()).toEqual([
      ["Quente", "red"],
      ["Morno", "pink"],
      ["Frio", "blue"],
    ]);
    expect(parts).toEqual(
      [...tags.rows.values()].map(({ id, label, color }) => ({
        key: `tag:${label.toLowerCase()}`,
        type: "tag",
        id,
        label,
        color,
        isNew: true,
      })),
    );
  });

  it("reuses a tag the account has, whatever its case, and keeps its color", async () => {
    const mine = await tags.create("a-1", { label: "quente", color: "gray" });
    const { parts } = await apply.execute(input);
    expect(parts.map(({ isNew }) => isNew)).toEqual([false, true, true]);
    expect(parts[0]).toMatchObject({
      id: mine.id,
      label: "quente",
      color: "gray",
    });
    expect(stored()).toHaveLength(3);
  });

  it("leaves out the skipped pieces, and refuses to leave out all of them", async () => {
    await apply.execute({ ...input, skip: ["tag:morno"] });
    expect(stored().map(([label]) => label)).toEqual(["Quente", "Frio"]);
    await expect(
      apply.execute({
        ...input,
        requestId: "r-2",
        skip: ["tag:quente", "tag:morno", "tag:frio"],
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: ErrorCodes.MARKETPLACE_NOTHING_TO_APPLY,
    });
    expect(applications.rows).toHaveLength(1);
  });

  it("answers the first application when the request comes again", async () => {
    const first = await apply.execute(input);
    expect(await apply.execute(input)).toEqual(first);
    expect(applications.rows).toHaveLength(1);
  });

  it("creates no agent when nobody applied it, whatever the seat", async () => {
    const byAgent = { ...input, userId: null, key: "agents-sdr-de-inbound" };
    await expect(
      apply.execute({ ...byAgent, seat: seatOf(["AI_ACTIONS"], "ADMIN") }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(await world.agents.list("a-1")).toEqual([]);
    expect(applications.rows).toEqual([]);
    await apply.execute({ ...input, userId: null });
    expect(applications.rows[0]?.userId).toBeNull();
  });

  it("refuses a model that does not exist, and a kind the seat cannot create", async () => {
    await expect(
      apply.execute({ ...input, key: "tags-nada" }),
    ).rejects.toMatchObject({ code: ErrorCodes.MARKETPLACE_MODEL_NOT_FOUND });
    await expect(
      apply.execute({ ...input, seat: seatOf(["CONTACTS"]) }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(tags.rows.size).toBe(0);
  });

  describe("a pipeline", () => {
    const sale = {
      ...input,
      seat: seatOf(["PIPELINE"]),
      key: "pipeline-venda",
    };
    const stagesOf = (pipelineId: string | undefined) =>
      [...world.stages.rows.values()]
        .filter((stage) => stage.pipelineId === pipelineId)
        .sort((a, b) => a.position - b.position)
        .map(({ name, kind }) => [name, kind]);

    it("is made in the default group with its stages in order and its lost reasons", async () => {
      const { parts } = await apply.execute(sale);
      const [pipeline] = parts;
      const reasons = parts.filter(({ type }) => type === "lostReason");
      expect(pipeline).toMatchObject({
        key: "pipeline:venda",
        type: "pipeline",
        label: "Venda",
        isNew: true,
      });
      const stages = stagesOf(pipeline?.id);
      expect(stages.at(0)).toEqual(["Base", "ENTRY"]);
      expect(stages.at(-1)).toEqual(["Concluído", "EXIT"]);
      expect(pipeline?.type === "pipeline" && pipeline.stages).toEqual(
        stages.map(([name]) => ({ name, color: expect.any(String) })),
      );
      expect(stages.length).toBeGreaterThan(2);
      expect(reasons.length).toBeGreaterThan(0);
      expect(reasons.map(({ label }) => label)).toEqual(
        [...world.reasons.rows.values()].map(({ label }) => label),
      );
      const [group] = await world.groups.list("a-1");
      expect(group?.isDefault).toBe(true);
    });

    it("blocks a duplicate installation and preserves the original pipeline and group after uninstall", async () => {
      const group = await world.groups.create("a-1", {
        name: "Comercial",
        color: "teal",
        emoji: "💼",
      });
      const named = await apply.execute({
        ...sale,
        names: { pipeline: "Vendas SP" },
        groupId: group.id,
      });
      expect(named.parts[0]?.label).toBe("Vendas SP");
      expect([...world.pipelines.rows.values()][0]?.groupId).toBe(group.id);
      await expect(
        apply.execute({ ...sale, requestId: "r-2" }),
      ).rejects.toMatchObject({
        code: ErrorCodes.MARKETPLACE_ALREADY_INSTALLED,
      });
      await applications.uninstall("a-1", sale.key);
      const third = await apply.execute({ ...sale, requestId: "r-3" });
      expect(third.parts[0]).toMatchObject({
        label: "Vendas SP",
        id: named.parts[0]?.id,
        isNew: false,
      });
      expect(world.pipelines.rows.size).toBe(1);
    });

    it("refuses a taken name and a group of another account", async () => {
      const group = await world.groups.ensureDefault("a-1");
      await world.pipelines.create("a-1", {
        groupId: group.id,
        name: "Manual",
      });
      await expect(
        apply.execute({
          ...sale,
          requestId: "r-2",
          names: { pipeline: "MANUAL" },
        }),
      ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_NAME_TAKEN });
      const theirs = await world.groups.create("b", {
        name: "Deles",
        color: "teal",
        emoji: "💼",
      });
      await expect(
        apply.execute({ ...sale, requestId: "r-3", groupId: theirs.id }),
      ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_GROUP_NOT_FOUND });
      expect(world.pipelines.rows.size).toBe(1);
    });

    it("reuses a lost reason the account has, and leaves out the skipped ones", async () => {
      const { parts } = await apply.execute(sale);
      const reasons = parts.filter(({ type }) => type === "lostReason");
      const [first, second] = reasons;
      await applications.uninstall("a-1", sale.key);
      const again = await apply.execute({
        ...sale,
        requestId: "r-2",
        skip: ["pipeline:venda", second?.key ?? ""],
      });
      expect(again.parts).toContainEqual({ ...first, isNew: false });
      expect(again.parts.map(({ key }) => key)).not.toContain(second?.key);
      expect(world.pipelines.rows.size).toBe(1);
      expect(world.reasons.rows.size).toBe(reasons.length);
    });
  });

  describe("e-mails", () => {
    const first = {
      ...input,
      seat: seatOf(["EMAIL_MARKETING"]),
      key: "emails-primeiro-contato",
    };
    const made = () =>
      [...world.emails.rows.values()].map(({ name, format }) => [name, format]);

    it("reuse the original named template after uninstall", async () => {
      const { parts } = await apply.execute({
        ...first,
        names: { emailTemplate: "Clínicas" },
      });
      const [template] = await world.emails.list("a-1");
      expect(parts).toEqual([
        {
          key: "email:primeiro contato",
          type: "email",
          id: template?.id,
          label: "Clínicas",
          subject: template?.toJSON().subject,
          format: "TEXT",
          isNew: true,
        },
      ]);
      expect(template?.toJSON().text).toContain("[sua empresa]");
      await applications.uninstall("a-1", first.key);
      const next = await apply.execute({ ...first, requestId: "r-2" });
      expect(next.parts[0]).toMatchObject({ id: template?.id, isNew: false });
      expect(made()).toEqual([["Clínicas", "TEXT"]]);
    });

    it("of a series are made in order, but the ones left out, each under its name", async () => {
      const { parts } = await apply.execute({
        ...first,
        key: "emails-serie-carrinho-em-tres-toques",
        skip: ["email:carrinho em três toques · 2. carrinho abandonado"],
        names: { emailTemplate: "Carrinho" },
      });
      expect(made()).toEqual([
        ["Carrinho em três toques · 1. Carrinho esquecido", "TEXT"],
        ["Carrinho em três toques · 3. Cupom de desconto", "HTML"],
      ]);
      expect(parts).toMatchObject([{ day: 0 }, { day: 3 }]);
      expect(JSON.stringify(parts)).not.toContain('"body"');
    });

    it("of a series keep their name even when only one is made", async () => {
      await apply.execute({
        ...first,
        key: "emails-serie-carrinho-em-tres-toques",
        skip: [
          "email:carrinho em três toques · 2. carrinho abandonado",
          "email:carrinho em três toques · 3. cupom de desconto",
        ],
        names: { emailTemplate: "Carrinho" },
      });
      expect(made()).toEqual([
        ["Carrinho em três toques · 1. Carrinho esquecido", "TEXT"],
      ]);
    });

    it("are refused to who cannot create them", async () => {
      await expect(
        apply.execute({ ...first, seat: seatOf(["CONTACTS"]) }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(world.emails.rows.size).toBe(0);
    });
  });

  describe("an agent", () => {
    const reception = {
      ...input,
      seat: seatOf(["AI_ACTIONS"], "ADMIN"),
      key: "agents-recepcao",
    };
    const made = async () =>
      (await world.agents.list("a-1")).map((agent) => agent.toJSON());

    it("is born on, with its queue paused, and as the catalog says", async () => {
      const { parts } = await apply.execute(reception);
      const [agent] = await made();
      expect(agent).toMatchObject({
        name: "Recepção",
        active: true,
        queuePaused: { reason: "manual" },
        confirmsDone: true,
        responseWebhookUrl: null,
        hears: { "chat.started": true, "action.decided": true },
        reach: { unassigned: true, pipelineIds: [], deviceIds: [] },
        policy: { send_message: "direct", delete_contacts: "blocked" },
        instructions: expect.stringContaining("Como trabalhar"),
      });
      expect(parts).toMatchObject([
        {
          key: "agent:recepção",
          type: "agent",
          id: agent?.id,
          label: "Recepção",
          agentKey: agent?.key,
          isNew: true,
        },
      ]);
      expect(JSON.stringify(parts)).not.toMatch(/"(setup|instructions)"/);
    });

    it("keeps the agent key, color and reach after uninstall", async () => {
      const reach = { unassigned: true, pipelineIds: ["p"], deviceIds: ["d"] };
      await apply.execute({
        ...reception,
        names: { agent: "Recepção SP" },
        reach,
      });
      const before = await made();
      await applications.uninstall("a-1", reception.key);
      const next = await apply.execute({ ...reception, requestId: "r-2" });
      expect(next.parts[0]).toMatchObject({
        label: "Recepção SP",
        isNew: false,
      });
      expect(await made()).toEqual(before);
      expect(before[0]?.reach).toEqual(reach);
    });

    it("works only on what is given to it when the catalog says so, whatever is asked", async () => {
      await apply.execute({
        ...reception,
        key: "agents-retencao-de-clientes",
        reach: { unassigned: true, pipelineIds: [], deviceIds: [] },
      });
      expect((await made())[0]?.reach.unassigned).toBe(false);
    });

    it("is refused to who is not an ADMIN, and over the limit of the account", async () => {
      await expect(
        apply.execute({ ...reception, seat: seatOf(["AI_ACTIONS"]) }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      for (let n = 0; n < MAX_AGENTS_PER_ACCOUNT; n += 1)
        world.agents.seed({ accountId: "a-1", name: `Agente ${n}` });
      await expect(apply.execute(reception)).rejects.toMatchObject({
        code: ErrorCodes.AGENT_LIMIT_REACHED,
      });
      expect(await made()).toHaveLength(MAX_AGENTS_PER_ACCOUNT);
    });
  });

  describe("a kit", () => {
    const team = {
      ...input,
      seat: seatOf(
        ["PIPELINE", "TAGS", "EMAIL_MARKETING", "AI_ACTIONS"],
        "ADMIN",
      ),
      key: "kits-time-comercial-b2b",
    };

    it("makes everything inside, and its agents follow its own pipelines", async () => {
      const { parts } = await apply.execute(team);
      const idOf = new Map(parts.map(({ key, id }) => [key, id]));
      expect(new Set(parts.map(({ type }) => type))).toEqual(
        new Set([
          "pipeline",
          "fieldTemplate",
          "lostReason",
          "tag",
          "email",
          "agent",
        ]),
      );
      const agents = parts.filter((part) => part.type === "agent");
      const followed = agents.filter(({ follows = [] }) => follows.length > 0);
      expect(followed.length).toBeGreaterThan(0);
      for (const { id, follows = [] } of agents)
        expect((await world.agents.findById("a-1", id))?.reach).toMatchObject({
          pipelineIds: follows.map((key) => idOf.get(key)),
        });
    });

    it("puts every pipeline in the group chosen, and gives the names of one model to none", async () => {
      const group = await world.groups.create("a-1", {
        name: "Comercial",
        color: "teal",
        emoji: "💼",
      });
      const { parts } = await apply.execute({
        ...team,
        groupId: group.id,
        names: { pipeline: "X", agent: "X", emailTemplate: "X" },
        reach: { unassigned: false, pipelineIds: [], deviceIds: [] },
      });
      const pipelines = [...world.pipelines.rows.values()];
      expect(pipelines.length).toBeGreaterThan(1);
      expect(pipelines.every(({ groupId }) => groupId === group.id)).toBe(true);
      expect(parts.map(({ label }) => label)).not.toContain("X");
      const agents = await world.agents.list("a-1");
      expect(agents.some(({ reach }) => reach.unassigned)).toBe(true);
    });

    it("lets an agent hear of every pipeline when the ones it follows are left out", async () => {
      const { parts } = await apply.execute({
        ...team,
        skip: [
          "pipeline:outbound",
          "pipeline:inbound",
          "pipeline:inside sales",
        ],
      });
      expect(parts.some(({ type }) => type === "pipeline")).toBe(false);
      for (const { reach } of await world.agents.list("a-1"))
        expect(reach.pipelineIds).toEqual([]);
    });

    it("comes without what the seat cannot create", async () => {
      const { parts } = await apply.execute({
        ...team,
        seat: seatOf(["PIPELINE", "AI_ACTIONS"]),
      });
      expect(new Set(parts.map(({ type }) => type))).toEqual(
        new Set(["pipeline", "fieldTemplate", "lostReason"]),
      );
      expect(await world.agents.list("a-1")).toEqual([]);
    });
  });

  describe("custom fields", () => {
    const meeting = {
      ...input,
      seat: seatOf(["PIPELINE"]),
      key: "customFields-reuniao",
    };
    const made = () =>
      [...world.fieldTemplates.rows.values()].map(({ template }) => template);

    it("are made in order, with their options, linked to nothing by themselves", async () => {
      const { parts } = await apply.execute(meeting);
      const [template] = made();
      expect(parts).toMatchObject([
        {
          key: "fields:reunião",
          type: "fieldTemplate",
          label: "Reunião",
          record: "deal",
          isNew: true,
          id: template?.id,
        },
      ]);
      const [part] = parts;
      const wanted = part?.type === "fieldTemplate" ? part.fields : [];
      const saved = template?.toJSON();
      expect(saved).toMatchObject({
        appliesToContacts: false,
        appliesToDeals: false,
      });
      expect(
        saved?.fields.map(({ label, type, options }) => ({
          label,
          type,
          ...(options.length > 0 && {
            options: options.map((option) => option.label),
          }),
        })),
      ).toEqual(wanted);
    });

    it("take the name chosen and link themselves to every new record of their kind", async () => {
      await apply.execute({
        ...meeting,
        names: { fieldTemplate: "Reunião comercial" },
        autoLink: true,
      });
      expect(made()[0]?.toJSON()).toMatchObject({
        name: "Reunião comercial",
        appliesToContacts: false,
        appliesToDeals: true,
      });
      await apply.execute({
        ...meeting,
        key: "customFields-endereco",
        requestId: "r-2",
        autoLink: true,
      });
      expect(made()[1]?.toJSON()).toMatchObject({
        appliesToContacts: true,
        appliesToDeals: false,
      });
      await expect(
        apply.execute({
          ...meeting,
          key: "customFields-qualificacao-bant",
          requestId: "r-3",
          names: { fieldTemplate: "REUNIÃO COMERCIAL" },
        }),
      ).rejects.toMatchObject({
        code: ErrorCodes.CUSTOM_FIELD_TEMPLATE_NAME_TAKEN,
      });
    });

    it("come in a kit without the pieces the seat cannot create", async () => {
      const mine = world.fieldTemplates.seed({
        accountId: "a-1",
        name: "Reunião",
      });
      const { parts } = await apply.execute({
        ...meeting,
        key: "pipeline-inside-sales",
        autoLink: true,
      });
      const inside = parts.filter(({ type }) => type === "fieldTemplate");
      expect(inside).toContainEqual(
        expect.objectContaining({ id: mine.id, isNew: false }),
      );
      expect(made()).toHaveLength(inside.length);
      // Every record of the account is not for a kit to change.
      expect(
        made()
          .map((template) => template.toJSON())
          .filter((each) => each.appliesToContacts || each.appliesToDeals),
      ).toEqual([]);
      expect(parts.some(({ type }) => type === "tag")).toBe(false);
      expect(tags.rows.size).toBe(0);
    });

    it("bring the tags to who can create them", async () => {
      const { parts } = await apply.execute({
        ...meeting,
        seat: seatOf(["PIPELINE", "TAGS"]),
        key: "pipeline-inside-sales",
      });
      const brought = parts.filter(({ type }) => type === "tag");
      expect(brought.length).toBeGreaterThan(0);
      expect(tags.rows.size).toBe(brought.length);
    });
  });
});
