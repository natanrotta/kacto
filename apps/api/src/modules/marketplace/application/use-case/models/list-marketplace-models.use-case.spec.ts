import { InMemoryMarketplaceApplicationsRepository } from "@modules/marketplace/test/in-memory-marketplace-applications.repository";
import { seatOf } from "@modules/marketplace/test/seat";
import { ListMarketplaceModelsUseCase } from "./list-marketplace-models.use-case";

describe("ListMarketplaceModelsUseCase", () => {
  const applications = new InMemoryMarketplaceApplicationsRepository({
    "u-1": "Ana",
  });
  const list = new ListMarketplaceModelsUseCase(applications);

  it("shows only the kinds the seat can create", async () => {
    const { models } = await list.execute("a-1", seatOf(["TAGS"]));
    expect(models).toContainEqual(
      expect.objectContaining({
        key: "tags-temperatura",
        tags: [
          { label: "Quente", color: "red" },
          { label: "Morno", color: "pink" },
          { label: "Frio", color: "blue" },
        ],
        lastApplied: null,
      }),
    );
    expect(new Set(models.map(({ kind }) => kind))).toEqual(new Set(["tags"]));
    const sales = await list.execute("a-1", seatOf(["PIPELINE"]));
    expect(new Set(sales.models.map(({ kind }) => kind))).toEqual(
      new Set(["kits", "pipeline", "customFields", "lostReasons"]),
    );
    const contacts = await list.execute("a-1", seatOf(["CONTACTS"]));
    expect(new Set(contacts.models.map(({ kind }) => kind))).toEqual(
      new Set(["customFields"]),
    );
    expect(await list.execute("a-1", seatOf(["INBOX"]))).toEqual({
      models: [],
    });
  });

  it("shows the agents only to an ADMIN, without their texts and policies", async () => {
    expect(await list.execute("a-1", seatOf(["AI_ACTIONS"]))).toEqual({
      models: [],
    });
    const { models } = await list.execute(
      "a-1",
      seatOf(["AI_ACTIONS"], "ADMIN"),
    );
    expect(new Set(models.map(({ kind }) => kind))).toEqual(
      new Set(["agents"]),
    );
    const kits = await list.execute("a-1", seatOf(["PIPELINE"]));
    for (const all of [models, kits.models])
      expect(JSON.stringify(all)).not.toMatch(/"(policy|instructions)":/);
  });

  it("tells the subject of each e-mail, and leaves the bodies out", async () => {
    const { models } = await list.execute("a-1", seatOf(["EMAIL_MARKETING"]));
    expect(new Set(models.map(({ kind }) => kind))).toEqual(
      new Set(["emails"]),
    );
    expect(models).toContainEqual({
      key: "emails-ultima-mensagem",
      kind: "emails",
      area: "sales",
      intent: expect.any(String),
      name: "Última mensagem",
      description: expect.any(String),
      emails: [
        {
          name: "Última mensagem",
          subject: expect.any(String),
          format: "TEXT",
        },
      ],
      lastApplied: null,
    });
    expect(JSON.stringify(models)).not.toMatch(/"(html|text|body)":/);
  });

  it("says when the account applied it, and nothing of another account", async () => {
    await applications.applyOnce(
      {
        accountId: "a-1",
        userId: "u-1",
        modelKey: "tags-temperatura",
        requestId: "r-1",
      },
      async () => [],
    );
    const lastOf = async (accountId: string) =>
      (await list.execute(accountId, seatOf(["TAGS"]))).models.find(
        ({ key }) => key === "tags-temperatura",
      )?.lastApplied;
    expect(await lastOf("a-1")).toEqual({ at: expect.any(String), by: "Ana" });
    expect(await lastOf("a-2")).toBeNull();
  });
});
