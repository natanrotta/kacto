import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { ErrorCodes } from "@shared/error/error-codes";
import { noTestDatabase } from "@test/database";
import { fakeContentCipher } from "@test/mocks";
import { PrismaOfficialAccountsRepository } from "./prisma-official-accounts.repository";

describe.skipIf(noTestDatabase)("PrismaOfficialAccountsRepository", () => {
  const sut = new PrismaOfficialAccountsRepository(fakeContentCipher());
  const accounts: string[] = [];
  let accountId: string;
  let wabaId: string;

  const createAccount = async (): Promise<string> => {
    const { id } = await prisma.account.create({ data: { name: "spec" } });
    accounts.push(id);
    return id;
  };
  const register = (
    overrides: Partial<Parameters<typeof sut.register>[0]> = {},
  ) =>
    sut.register({
      accountId,
      name: randomUUID(),
      webhookSecret: "secret",
      wabaId,
      businessId: null,
      token: "token-1",
      tokenExpiresAt: null,
      phone: {
        id: randomUUID(),
        displayPhoneNumber: "+55 11 99999-0000",
        verifiedName: "Loja",
        qualityRating: "GREEN",
      },
      ...overrides,
    });
  const official = (deviceId: string) =>
    prisma.device_whatsapp_official.findUniqueOrThrow({
      where: { device_id: deviceId },
    });
  const statuses = async (deviceId: string) =>
    (
      await prisma.device_event.findMany({
        where: { device_id: deviceId, type: "official.status" },
        orderBy: { seq: "asc" },
      })
    ).map(({ payload }) => payload);

  beforeEach(async () => {
    accountId = await createAccount();
    wabaId = randomUUID();
  });
  afterEach(async () => {
    await prisma.account.deleteMany({
      where: { id: { in: accounts.splice(0) } },
    });
  });

  it("creates the device and its account, with the token sealed", async () => {
    const deviceId = await register();
    expect(await sut.findCredentials(accountId, deviceId)).toMatchObject({
      deviceId,
      wabaId,
      token: "token-1",
      status: "PENDING_WEBHOOK",
    });
    const account = await prisma.whatsapp_official_account.findUniqueOrThrow({
      where: { waba_id: wabaId },
    });
    expect(account.token_encrypted).not.toBe("token-1");
    expect(
      await prisma.device.findUnique({ where: { id: deviceId } }),
    ).toMatchObject({
      type: "WHATSAPP_OFFICIAL",
      identifier: "5511999990000",
    });
    expect(
      await sut.findCredentials(await createAccount(), deviceId),
    ).toBeNull();
  });

  it("a second number of one WABA shares it, and the newest token", async () => {
    const [first, second] = [
      await register(),
      await register({ token: "token-2" }),
    ];
    const credentials = await Promise.all(
      [first, second].map((id) => sut.findCredentials(accountId, id)),
    );
    expect(credentials.map((found) => found?.token)).toEqual([
      "token-2",
      "token-2",
    ]);
    expect(new Set(credentials.map((c) => c?.officialAccountId)).size).toBe(1);
    const unrelated = await register({ wabaId: randomUUID() });
    const other = await register({
      accountId: await createAccount(),
      wabaId: randomUUID(),
    });
    const mark = (officialAccountId: string) =>
      sut.setStatusInternal(
        { officialAccountId },
        "CREDENTIALS_INVALID",
        "auth_invalid",
      );
    await Promise.all(credentials.map((c) => mark(c!.officialAccountId)));
    const changed = [{ status: "CREDENTIALS_INVALID", reason: "auth_invalid" }];
    expect(await statuses(first)).toEqual(changed);
    expect(await statuses(second)).toEqual(changed);
    expect(await statuses(unrelated)).toEqual([]);
    expect(await statuses(other)).toEqual([]);
  });

  it("delivers each changed status once across pages of a shared token", async () => {
    const first = await register();
    const owner = await official(first);
    const ids = Array.from({ length: 102 }, () => randomUUID());
    await prisma.device.createMany({
      data: ids.map((id) => ({
        id,
        account_id: accountId,
        type: "WHATSAPP_OFFICIAL" as const,
        name: id,
        signing_secret: "secret",
      })),
    });
    await prisma.device_whatsapp_official.createMany({
      data: ids.map((id) => ({
        device_id: id,
        account_id: accountId,
        official_account_id: owner.official_account_id,
        phone_number_id: id,
        display_phone_number: "+55",
      })),
    });
    // The device that triggered the check can disappear before either page.
    await sut.delete(accountId, first);
    const mark = () =>
      sut.setStatusInternal(
        { officialAccountId: owner.official_account_id },
        "CREDENTIALS_INVALID",
        "auth_invalid",
      );
    await mark();
    await mark();
    const devices = { in: ids };
    expect(
      await prisma.device_whatsapp_official.count({
        where: { device_id: devices, status: "CREDENTIALS_INVALID" },
      }),
    ).toBe(102);
    expect(
      await prisma.device_event.count({
        where: {
          device_id: devices,
          type: "official.status",
          seq: 1,
          disposition: null,
        },
      }),
    ).toBe(102);
    expect(
      await prisma.device_event.count({
        where: { device_id: devices, type: "official.status" },
      }),
    ).toBe(102);
  });

  it("two registrations of a new WABA at once both work", async () => {
    const ids = await Promise.all([register(), register(), register()]);
    expect(new Set(ids).size).toBe(3);
    expect(
      await prisma.whatsapp_official_account.count({
        where: { waba_id: wabaId },
      }),
    ).toBe(1);
  });

  it("refuses a name, a number or a WABA that is in use, and changes nothing", async () => {
    const name = randomUUID();
    const phone = {
      id: randomUUID(),
      displayPhoneNumber: "+55",
      verifiedName: null,
      qualityRating: null,
    };
    const deviceId = await register({ name, phone });
    const other = await createAccount();
    for (const [change, code] of [
      [{ name }, ErrorCodes.DEVICE_NAME_TAKEN],
      [{ phone }, ErrorCodes.OFFICIAL_ALREADY_REGISTERED],
      [{ accountId: other }, ErrorCodes.OFFICIAL_ALREADY_REGISTERED],
      [
        { accountId: other, wabaId: randomUUID(), phone },
        ErrorCodes.OFFICIAL_ALREADY_REGISTERED,
      ],
    ] as const) {
      await expect(
        register({ token: "stolen", ...change }),
      ).rejects.toMatchObject({ code });
    }
    expect((await sut.findCredentials(accountId, deviceId))?.token).toBe(
      "token-1",
    );
    expect(await prisma.device.count({ where: { account_id: other } })).toBe(0);
    expect(
      await prisma.whatsapp_official_account.count({
        where: { account_id: other },
      }),
    ).toBe(0);
  });

  it("the WABA goes away with its last device, and only its owner can do it", async () => {
    const [first, second] = [await register(), await register()];
    await expect(
      sut.delete(await createAccount(), first),
    ).rejects.toMatchObject({ code: ErrorCodes.DEVICE_NOT_FOUND });
    expect(await sut.delete(accountId, first)).toBe(false);
    expect(await sut.delete(accountId, second)).toBe(true);
    expect(await sut.findAccountByWabaInternal(wabaId)).toBeNull();
    expect(await sut.findCredentialsInternal(second)).toBeNull();
  });

  it("a status is saved and told only when it changes", async () => {
    const deviceId = await register();
    const set = (
      status: "BLOCKED" | "CREDENTIALS_INVALID",
      reason: string | null,
    ) => sut.setStatusInternal([deviceId], status, reason);
    await set("BLOCKED", "payment_issue");
    await Promise.all([
      set("BLOCKED", "payment_issue"),
      set("BLOCKED", "payment_issue"),
    ]);
    await set("BLOCKED", "account_blocked");
    await set("BLOCKED", null);
    expect(await statuses(deviceId)).toEqual([
      { status: "BLOCKED", reason: "payment_issue" },
      { status: "BLOCKED", reason: "account_blocked" },
      { status: "BLOCKED" },
    ]);
  });

  it("the first webhook activates it, once", async () => {
    const deviceId = await register();
    const now = new Date("2026-01-01T12:00:00.000Z");
    await Promise.all(
      [1, 2, 3].map(() => sut.markWebhookReceivedInternal(deviceId, now)),
    );
    expect(await official(deviceId)).toMatchObject({
      status: "ACTIVE",
      first_webhook_at: now,
    });
    expect(await statuses(deviceId)).toEqual([{ status: "ACTIVE" }]);
  });

  it("a webhook does not hide a problem with the token", async () => {
    const deviceId = await register();
    await sut.setStatusInternal(
      [deviceId],
      "CREDENTIALS_INVALID",
      "auth_invalid",
    );
    await sut.markWebhookReceivedInternal(deviceId, new Date());
    expect((await official(deviceId)).status).toBe("CREDENTIALS_INVALID");
  });

  it("a new token brings back only what waited for one", async () => {
    const [waiting, blocked, working] = [
      await register(),
      await register(),
      await register(),
    ];
    await sut.markWebhookReceivedInternal(working, new Date());
    await sut.setStatusInternal(
      [waiting, working],
      "CREDENTIALS_INVALID",
      "auth_invalid",
    );
    await sut.setStatusInternal([blocked], "BLOCKED", "payment_issue");
    const credentials = await sut.findCredentials(accountId, waiting);

    await expect(
      sut.updateToken(
        await createAccount(),
        credentials!.officialAccountId,
        "stolen",
        null,
      ),
    ).rejects.toMatchObject({ code: ErrorCodes.DEVICE_NOT_FOUND });
    await sut.updateToken(
      accountId,
      credentials!.officialAccountId,
      "token-3",
      null,
    );
    expect((await sut.findCredentialsInternal(blocked))?.token).toBe("token-3");
    expect((await official(waiting)).status).toBe("PENDING_WEBHOOK");
    expect((await official(working)).status).toBe("ACTIVE");
    expect((await official(blocked)).status).toBe("BLOCKED");
  });

  it("lists the devices whose token ended, until they are marked", async () => {
    const now = new Date();
    const days = (count: number) =>
      new Date(now.getTime() + count * 24 * 60 * 60 * 1000);
    const deviceOf = async (tokenExpiresAt: Date | null) => {
      wabaId = randomUUID();
      return register({ tokenExpiresAt });
    };
    const ended = await deviceOf(days(-1));
    const soon = await deviceOf(days(5));
    const forever = await deviceOf(null);

    const listed = await sut.listExpiredTokenDevicesInternal(now, 10_000);
    expect(listed).toContain(ended);
    expect(listed).not.toContain(soon);
    expect(listed).not.toContain(forever);

    await sut.setStatusInternal([ended], "CREDENTIALS_INVALID", "auth_invalid");
    expect(
      await sut.listExpiredTokenDevicesInternal(now, 10_000),
    ).not.toContain(ended);
  });

  it("finds the device of a number, and the account of a WABA", async () => {
    const id = randomUUID();
    const deviceId = await register({
      phone: {
        id,
        displayPhoneNumber: "+55",
        verifiedName: null,
        qualityRating: null,
      },
    });
    expect(await sut.findByPhoneNumberInternal(id)).toEqual({
      accountId,
      deviceId,
    });
    expect(await sut.findByPhoneNumberInternal("nobody")).toBeNull();
    const officialAccountId = await sut.findAccountByWabaInternal(wabaId);
    expect(
      await sut.findAccountCredentialsInternal(officialAccountId!, "templates"),
    ).toMatchObject({ wabaId, token: "token-1" });
    await prisma.account_feature.deleteMany({
      where: { account_id: accountId, key: "TEMPLATES" },
    });
    expect(
      await sut.findAccountCredentialsInternal(officialAccountId!, "templates"),
    ).toBeNull();
    expect(
      await sut.findAccountCredentialsInternal(
        officialAccountId!,
        "resubscribe",
      ),
    ).not.toBeNull();
    await prisma.account.update({
      where: { id: accountId },
      data: { deleted_at: new Date() },
    });
    expect(
      await sut.findAccountCredentialsInternal(
        officialAccountId!,
        "resubscribe",
      ),
    ).toBeNull();
  });
});
