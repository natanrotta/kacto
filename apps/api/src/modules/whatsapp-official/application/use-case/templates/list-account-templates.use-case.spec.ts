import { ACCOUNT_TEMPLATES_LIMIT } from "@pingo/shared-types";
import {
  mockMessageTemplatesRepository,
  mockOfficialAccountsRepository,
} from "@modules/whatsapp-official/test/mock-official.repositories";
import {
  makeSync,
  makeTemplate,
} from "@modules/whatsapp-official/test/official.factory";
import { ErrorCodes } from "@shared/error/error-codes";
import { ListAccountTemplatesUseCase } from "./list-account-templates.use-case";

const NOW = new Date("2026-03-31T12:00:00.000Z");

function setup() {
  const accounts = mockOfficialAccountsRepository();
  accounts.listAccounts.mockResolvedValue([
    {
      officialAccountId: "official-account-1",
      wabaId: "100",
      deviceIds: ["device-1", "device-2"],
    },
    {
      officialAccountId: "official-account-2",
      wabaId: "200",
      deviceIds: ["device-3"],
    },
  ]);
  const templates = mockMessageTemplatesRepository();
  const jobs = {
    oldestPending: vi.fn<() => Promise<Date | null>>().mockResolvedValue(null),
  };
  const sut = new ListAccountTemplatesUseCase(accounts, templates, jobs);
  return { accounts, templates, sut, jobs };
}

describe("ListAccountTemplatesUseCase", () => {
  it("reads a single ID outside the first page and refuses another account cursor", async () => {
    const { sut, templates, accounts } = setup();
    const first = makeTemplate({ id: "template-a" });
    const second = makeTemplate({ id: "template-b" });
    templates.listByAccount
      .mockResolvedValueOnce([first, second])
      .mockResolvedValueOnce([second]);
    const page = await sut.page("a", null, { limit: 1 });
    expect(page.items.map((t) => t.id)).toEqual(["template-a"]);
    const cursor = page.meta.nextCursor!;
    await expect(sut.page("b", null, { cursor })).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(
      (await sut.page("a", null, { cursor })).items.map((t) => t.id),
    ).toEqual(["template-b"]);
    accounts.listAccounts.mockResolvedValue([
      {
        officialAccountId: "official-account-1",
        wabaId: "100",
        deviceIds: ["device-1"],
      },
    ]);
    templates.find.mockResolvedValue(second);
    expect((await sut.find("a", "device-1", "template-b"))?.id).toBe(
      "template-b",
    );
    expect(templates.find).toHaveBeenCalledWith(
      "official-account-1",
      "template-b",
    );
    expect(templates.listByAccount).toHaveBeenCalledTimes(2);
  });
  it("tracks pending work on the 101st WABA, then missing and failed imports", async () => {
    const { accounts, templates, jobs, sut } = setup();
    const rows = Array.from({ length: 101 }, (_, i) => ({
      officialAccountId: String(i),
      wabaId: String(i),
      deviceIds: [],
    }));
    accounts.listAccounts.mockImplementation(async (_accountId, window) =>
      window?.after ? rows.slice(100) : rows.slice(0, 100),
    );
    jobs.oldestPending.mockResolvedValueOnce(null).mockResolvedValueOnce(NOW);
    expect((await sut.execute("a", null)).sync?.status).toBe("PENDING");
    expect(jobs.oldestPending).toHaveBeenLastCalledWith(
      "meta-template-import",
      ["100"],
    );
    expect((await sut.execute("a", null)).sync).toBeNull();
    templates.lastSyncs
      .mockResolvedValueOnce(new Map())
      .mockResolvedValueOnce(
        new Map([["100", makeSync({ status: "FAILED" })]]),
      );
    expect((await sut.execute("a", null)).sync?.status).toBe("FAILED");
  });

  it("lists the templates of every WABA of the account, with their sends", async () => {
    const { sut, accounts, templates } = setup();
    const first = makeTemplate({ id: "template-a" });
    const second = makeTemplate({
      id: "template-b",
      officialAccountId: "official-account-2",
      metaTemplateId: "meta-b",
    });
    templates.listByAccount.mockResolvedValue([first, second]);
    templates.countSends.mockResolvedValue(new Map([["template-a", 12]]));

    const result = await sut.execute("account-1", null, NOW);

    expect(accounts.listAccounts).toHaveBeenCalledWith(
      "account-1",
      expect.objectContaining({ take: 100, deviceId: null }),
    );
    expect(templates.listByAccount).toHaveBeenCalledWith(
      "account-1",
      null,
      ACCOUNT_TEMPLATES_LIMIT + 1,
    );
    expect(result.truncated).toBe(false);
    expect(templates.countSends).toHaveBeenCalledWith(
      "account-1",
      new Date("2026-03-01T12:00:00.000Z"),
      null,
      ["template-a", "template-b"],
    );
    expect(result.templates).toEqual([
      {
        ...first.toJSON(),
        metaTemplateId: first.metaTemplateId,
        wabaId: "100",
        deviceIds: ["device-1", "device-2"],
        recentSends: 12,
      },
      {
        ...second.toJSON(),
        metaTemplateId: "meta-b",
        wabaId: "200",
        deviceIds: ["device-3"],
        recentSends: 0,
      },
    ]);
  });

  it("narrows to the WABA of one device, and counts only its sends", async () => {
    const { sut, templates } = setup();
    templates.listByAccount.mockResolvedValue([
      makeTemplate({
        id: "template-b",
        officialAccountId: "official-account-2",
      }),
    ]);
    await sut.execute("account-1", "device-3", NOW);
    expect(templates.listByAccount).toHaveBeenCalledWith(
      "account-1",
      "official-account-2",
      ACCOUNT_TEMPLATES_LIMIT + 1,
    );
    expect(templates.countSends).toHaveBeenCalledWith(
      "account-1",
      expect.any(Date),
      "device-3",
      ["template-b"],
    );
    expect(templates.lastSyncs).toHaveBeenCalledWith(["official-account-2"]);
  });

  it("does not see a device of another account", async () => {
    const { sut, templates } = setup();
    await expect(
      sut.execute("account-1", "device-of-another-account", NOW),
    ).rejects.toMatchObject({ code: ErrorCodes.DEVICE_NOT_FOUND });
    expect(templates.listByAccount).not.toHaveBeenCalled();
  });

  it("is empty without an official device", async () => {
    const { sut, accounts, templates } = setup();
    accounts.listAccounts.mockResolvedValue([]);
    await expect(sut.execute("account-1", null, NOW)).resolves.toEqual({
      templates: [],
      truncated: false,
      sync: null,
    });
    expect(templates.listByAccount).not.toHaveBeenCalled();
  });

  it("sums up the imports of the WABAs in view", async () => {
    const { sut, templates } = setup();
    templates.lastSyncs.mockResolvedValue(
      new Map([
        ["official-account-1", makeSync({ status: "DONE", savedTemplates: 2 })],
        ["official-account-2", makeSync({ savedTemplates: 1 })],
      ]),
    );
    const { sync } = await sut.execute("account-1", null, NOW);
    expect(sync).toMatchObject({ status: "DONE", savedTemplates: 3 });
  });

  it("says when there are more than it shows", async () => {
    const { sut, templates } = setup();
    templates.listByAccount.mockResolvedValue(
      Array.from({ length: ACCOUNT_TEMPLATES_LIMIT + 1 }, (_, index) =>
        makeTemplate({ id: `template-${index}` }),
      ),
    );
    const result = await sut.execute("account-1", null, NOW);
    expect(result.truncated).toBe(true);
    expect(result.templates).toHaveLength(ACCOUNT_TEMPLATES_LIMIT);
    expect(result.templates.at(-1)?.id).toBe(
      `template-${ACCOUNT_TEMPLATES_LIMIT - 1}`,
    );
  });

  it("was never imported while a WABA in view has no import", async () => {
    const { sut, templates } = setup();
    templates.lastSyncs.mockResolvedValue(
      new Map([
        ["official-account-1", makeSync({ status: "DONE", savedTemplates: 2 })],
      ]),
    );
    const { sync } = await sut.execute("account-1", null, NOW);
    expect(sync).toBeNull();
  });
});
