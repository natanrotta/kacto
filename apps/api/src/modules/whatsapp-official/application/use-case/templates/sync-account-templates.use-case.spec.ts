import type { TemplateImportService } from "@modules/whatsapp-official/application/service/template-import.service";
import { makeSync } from "@modules/whatsapp-official/test/official.factory";
import { makeOfficialContext } from "@modules/whatsapp-official/test/official.sut";
import { ErrorCodes } from "@shared/error/error-codes";
import { SyncAccountTemplatesUseCase } from "./sync-account-templates.use-case";

function setup(enabled = true) {
  const context = makeOfficialContext({ WHATSAPP_OFFICIAL_ENABLED: enabled });
  context.accounts.listAccounts.mockResolvedValue([
    {
      officialAccountId: "official-account-1",
      wabaId: "100",
      deviceIds: ["device-1"],
    },
    {
      officialAccountId: "official-account-2",
      wabaId: "200",
      deviceIds: ["device-2"],
    },
  ]);
  const imports = {
    import: vi.fn<TemplateImportService["import"]>(async () =>
      makeSync({ savedTemplates: 1 }),
    ),
    importLater: vi.fn<TemplateImportService["importLater"]>(),
  };
  const sut = new SyncAccountTemplatesUseCase(
    context.official,
    context.accounts,
    imports as unknown as TemplateImportService,
  );
  return { ...context, imports, sut };
}

describe("SyncAccountTemplatesUseCase", () => {
  it("queues every WABA of the account and answers before the import", async () => {
    const { sut, accounts, imports } = setup();
    const sync = await sut.execute("account-1", null);
    expect(accounts.listAccounts).toHaveBeenCalledWith(
      "account-1",
      expect.objectContaining({ take: 100, deviceId: null }),
    );
    expect(imports.importLater.mock.calls).toEqual([
      ["official-account-1"],
      ["official-account-2"],
    ]);
    expect(imports.import).not.toHaveBeenCalled();
    expect(sync).toMatchObject({ status: "PENDING", finishedAt: null });
  });

  it("imports only those of the WABA of one device", async () => {
    const { sut, imports } = setup();
    await sut.execute("account-1", "device-2");
    expect(imports.importLater.mock.calls).toEqual([["official-account-2"]]);
  });

  it("does not acknowledge a failed dispatch", async () => {
    const { sut, imports } = setup();
    imports.importLater.mockRejectedValueOnce(new Error("unavailable"));
    await expect(sut.execute("account-1", null)).rejects.toThrow("unavailable");
  });

  it("does not see a device of another account", async () => {
    const { sut, imports } = setup();
    await expect(
      sut.execute("account-1", "device-of-another-account"),
    ).rejects.toMatchObject({ code: ErrorCodes.DEVICE_NOT_FOUND });
    expect(imports.importLater).not.toHaveBeenCalled();
  });

  it("is null without an official device", async () => {
    const { sut, accounts } = setup();
    accounts.listAccounts.mockResolvedValue([]);
    await expect(sut.execute("account-1", null)).resolves.toBeNull();
  });

  it("refuses when the official API is off", async () => {
    const { sut, imports } = setup(false);
    await expect(sut.execute("account-1", null)).rejects.toMatchObject({
      code: ErrorCodes.OFFICIAL_DISABLED,
    });
    expect(imports.importLater).not.toHaveBeenCalled();
  });
});
