import { ServiceUnavailableError } from "@shared/error";
import { PrismaEmailVerificationPinRepository } from "@modules/auth/infrastructure/repository/prisma-email-verification-pin-repository";
import "reflect-metadata";
import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { AesGcmContentCipher } from "@core/provider/cipher/aes-gcm-content-cipher";
import { MAIL_QUEUE, MailPublisher } from "@core/provider/mail/deferred-mail";
import { storeMail } from "@core/database/mail-outbox";
import { PrismaPasswordResetTokenRepository } from "@modules/auth/infrastructure/repository/prisma-password-reset-token-repository";
import { noTestDatabase } from "@test/database";
import { mockJobQueue, mockLoggerProvider } from "@test/mocks";
import { deliverMail, recoverMail } from "./mail-jobs";

describe.skipIf(noTestDatabase)("transactional mail", () => {
  const cipher = new AesGcmContentCipher(randomBytes(32).toString("base64"));
  const queue = mockJobQueue();
  const publisher = new MailPublisher(cipher, queue, mockLoggerProvider());
  const store = new PrismaPasswordResetTokenRepository();
  const submit = vi.fn().mockResolvedValue("provider-receipt");
  const provider = { submit, send: vi.fn() };
  let accountId: string, userId: string;
  const ids: string[] = [];
  const prepare = (hash?: string) => {
    const intent = publisher.prepare(
      {
        to: userId + "@example.org",
        text: "secret-code",
        subject: "private",
        html: "private",
      },
      0,
      hash,
    );
    ids.push(intent.id);
    return intent;
  };
  const issue = async () => {
    const intent = prepare();
    await store.create({
      intent,
      userId,
      tokenHash: randomUUID(),
      expiresAt: new Date(Date.now() + 600000),
    });
    return intent;
  };
  const deliver = (id: string) => deliverMail(id, cipher, provider);
  const load = (id: string) =>
    prisma.mail_outbox.findUniqueOrThrow({ where: { id } });
  beforeEach(async () => {
    vi.clearAllMocks();
    accountId = randomUUID();
    userId = randomUUID();
    await prisma.account.create({ data: { id: accountId, name: "mail" } });
    await prisma.user.create({
      data: {
        id: userId,
        account_id: accountId,
        name: "test",
        email: userId + "@example.org",
        password: "hash",
        status: "ACTIVE",
      },
    });
  });
  afterEach(async () => {
    await prisma.mail_outbox.deleteMany({
      where: { id: { in: ids.splice(0) } },
    });
    await prisma.account.delete({ where: { id: accountId } });
  });
  it("serializes concurrent PIN issuers and records just one delivery", async () => {
    const pins = new PrismaEmailVerificationPinRepository();
    const create = () =>
      pins.create({
        userId,
        pinHash: randomUUID(),
        expiresAt: new Date(Date.now() + 60000),
        cooldownSeconds: 60,
        intent: prepare(),
      });
    const results = await Promise.allSettled([create(), create()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { statusCode: 429 },
    });
    expect(await prisma.mail_outbox.count({ where: { id: { in: ids } } })).toBe(
      1,
    );
  });
  it("rolls back the effect with the business write", async () => {
    const intent = prepare();
    await expect(
      prisma.$transaction(async (tx) => {
        await storeMail(tx, "reset", "r", new Date(), intent);
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    expect(await prisma.mail_outbox.count({ where: { id: intent.id } })).toBe(
      0,
    );
  });
  it("recovers after lost publication, sends once and purges the payload", async () => {
    const intent = await issue();
    const { id } = intent;
    queue.enqueue.mockRejectedValueOnce(new Error("offline"));
    await publisher.wake(intent);
    await recoverMail(queue);
    expect(queue.enqueue).toHaveBeenCalledWith(MAIL_QUEUE, { id }, { key: id });
    expect(
      JSON.stringify([await load(id), queue.enqueue.mock.calls]),
    ).not.toMatch(/secret-code|example.org/);
    await Promise.all([deliver(id), deliver(id)]);
    await deliver(id);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(await load(id)).toMatchObject({
      state: "sent",
      receipt: "provider-receipt",
      payload: null,
    });
  });
  it("cancels superseded or revoked messages", async () => {
    const first = await issue(),
      second = await issue();
    await deliver(first.id);
    await prisma.user.update({
      where: { id: userId },
      data: { token_version: 1 },
    });
    await deliver(second.id);
    expect(submit).not.toHaveBeenCalled();
    for (const row of [first, second])
      expect((await load(row.id)).state).toBe("cancelled");
  });
  it.each(["permanent", "transient"])(
    "handles %s provider errors",
    async (failure) => {
      const { id } = await issue();
      submit.mockRejectedValueOnce(
        new ServiceUnavailableError("Rejected", { failure }),
      );
      await deliver(id);
      const row = await load(id);
      expect(row.state).toBe(failure === "permanent" ? "failed" : "pending");
      expect(!!row.payload).toBe(failure !== "permanent");
      const token = await prisma.password_reset_token.findUniqueOrThrow({
        where: { id: row.resource_id },
      });
      expect(!!token.used_at).toBe(failure === "permanent");
      await deliver(id);
      expect(submit).toHaveBeenCalledOnce();
    },
  );
  const permanent = new ServiceUnavailableError("Rejected", {
    failure: "permanent",
  });
  it.each(["timeout", "lease"])(
    "keeps an uncertain %s outcome after a later refusal",
    async (mode) => {
      const { id } = await issue();
      if (mode === "timeout") {
        submit.mockRejectedValueOnce(new Error("timeout"));
        await deliver(id);
      }
      await prisma.mail_outbox.update({
        where: { id },
        data: {
          next_at: new Date(0),
          ...(mode === "lease" && { state: "sending", attempts: 1 }),
        },
      });
      submit.mockRejectedValueOnce(permanent);
      await deliver(id);
      const row = await load(id);
      expect(row.state).toBe("uncertain");
      const token = await prisma.password_reset_token.findUniqueOrThrow({
        where: { id: row.resource_id },
      });
      expect(token.used_at).toBeNull();
    },
  );
  it("invalidates the failed verification PIN", async () => {
    await prisma.user.update({
      where: { id: userId },
      data: { email_verified: false },
    });
    const intent = prepare();
    const pin = await new PrismaEmailVerificationPinRepository().create({
      userId,
      pinHash: randomUUID(),
      expiresAt: new Date(Date.now() + 60000),
      intent,
    });
    submit.mockRejectedValueOnce(permanent);
    await deliver(intent.id);
    const record = await prisma.email_verification_pin.findUniqueOrThrow({
      where: { id: pin.id },
    });
    expect(record.used_at).not.toBeNull();
  });
  it.each([false, true])(
    "expires the exact login code, respecting resend=%s",
    async (resend) => {
      await prisma.user.update({
        where: { id: userId },
        data: { email_verified: true },
      });
      const hash = randomUUID(),
        intent = prepare(hash);
      const login = await prisma.login_challenge.create({
        data: {
          user_id: userId,
          code_hash: hash,
          token_version: 0,
          expires_at: new Date(Date.now() + 60000),
        },
      });
      await storeMail(prisma, "login", login.id, login.expires_at, intent);
      submit.mockImplementationOnce(async () => {
        if (resend)
          await prisma.login_challenge.update({
            where: { id: login.id },
            data: { code_hash: randomUUID() },
          });
        throw permanent;
      });
      await deliver(intent.id);
      expect((await load(intent.id)).state).toBe("failed");
      const code = await prisma.login_challenge.findUniqueOrThrow({
        where: { id: login.id },
      });
      expect(code.expires_at > new Date()).toBe(resend);
    },
  );
  it("revokes a pending invitation when the provider rejects it", async () => {
    await prisma.account_membership.create({
      data: { user_id: userId, account_id: accountId, role: "ADMIN" },
    });
    const intent = prepare();
    const invite = await prisma.account_invite.create({
      data: {
        account_id: accountId,
        invited_by: userId,
        email: userId + "@example.org",
        token_hash: randomUUID(),
        expires_at: new Date(Date.now() + 60000),
      },
    });
    await storeMail(prisma, "invite", invite.id, invite.expires_at, intent);
    submit.mockRejectedValueOnce(permanent);
    await deliver(intent.id);
    const record = await prisma.account_invite.findUniqueOrThrow({
      where: { id: invite.id },
    });
    expect(record.status).toBe("REVOKED");
  });
  it("does not compensate after losing its lease", async () => {
    const { id } = await issue();
    submit.mockImplementationOnce(async () => {
      await prisma.mail_outbox.update({ where: { id }, data: { attempts: 2 } });
      throw permanent;
    });
    await deliver(id);
    const row = await load(id);
    expect(row.state).toBe("sending");
    const token = await prisma.password_reset_token.findUniqueOrThrow({
      where: { id: row.resource_id },
    });
    expect(token.used_at).toBeNull();
  });
  it("recovers a lost acknowledgement with the original provider key", async () => {
    const { id } = await issue();
    submit.mockRejectedValueOnce(new Error("lost acknowledgement"));
    await deliver(id);
    expect((await load(id)).state).toBe("pending");
    await deliver(id);
    expect(submit).toHaveBeenCalledTimes(1);
    await prisma.mail_outbox.update({
      where: { id },
      data: { next_at: new Date(0) },
    });
    await deliver(id);
    expect(submit.mock.calls.map((call) => call[1])).toEqual([
      "mail-" + id,
      "mail-" + id,
    ]);
    expect((await load(id)).state).toBe("sent");
  });
});
