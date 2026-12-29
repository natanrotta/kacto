import { mockMailProvider, mockAppConfig } from "@test/mocks";
import { SendInvitationUseCase } from "../../application/use-case/send-invitation.use-case";
import { LoginCode } from "@modules/auth/application/service/login-code";
import { PrismaLoginChallenge } from "@modules/auth/infrastructure/repository/prisma-login-challenge";
import { PLATFORM_FEATURES } from "@pingo/shared-types";
import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { addWhatsAppChat } from "@test/chats";
import { noTestDatabase } from "@test/database";
import { PrismaSessionStore } from "@modules/auth/infrastructure/repository/prisma-session-store";
import { PrismaUserRepository } from "@modules/user/infrastructure/repository/prisma-user-repository";
import { TeamRepository } from "./team-repository";
describe.skipIf(noTestDatabase)("team isolation", () => {
  const team = new TeamRepository(),
    sessions = new PrismaSessionStore(),
    users = new PrismaUserRepository();
  const accountIds: string[] = [];
  async function signup(
    invitation?: string,
    email = randomUUID() + "@example.com",
  ) {
    const { user } = await users.signUpTransaction({
      invitation,
      name: "spec",
      email,
      emailVerified: true,
      status: "ACTIVE",
      tokenExpiresAt: new Date(),
      refreshTokenExpiresAt: new Date(Date.now() + 60000),
      refreshTokenHash: randomUUID(),
    });
    accountIds.push(user.accountId);
    return user;
  }
  afterEach(async () => {
    await prisma.account.deleteMany({
      where: { id: { in: accountIds.splice(0) } },
    });
  });
  it("reads only active grants for regular requests and rechecks membership without a cached seat", async () => {
    const user = await signup(),
      other = await signup();
    await prisma.account_membership.create({
      data: { account_id: other.accountId, user_id: user.id, role: "USER" },
    });
    const session = await prisma.auth_session.create({
      data: {
        user_id: user.id,
        account_id: other.accountId,
        token_version: 0,
        refresh_hash: randomUUID(),
        expires_at: new Date(Date.now() + 60000),
      },
    });
    const read = () => sessions.read(session.id, user.id, 0, "active");
    expect(
      (await sessions.read(session.id, user.id, 0, "accounts"))?.accounts,
    ).toHaveLength(2);
    const active = await read();
    expect(active?.accounts.map((a) => a.id)).toEqual([other.accountId]);
    expect(active?.active?.id).toBe(other.accountId);
    await prisma.account_membership.updateMany({
      where: { account_id: other.accountId, user_id: user.id },
      data: { deleted_at: new Date() },
    });
    expect((await read())?.active).toBeUndefined();
    expect(await sessions.read(session.id, other.id, 0, "active")).toBeNull();
    await prisma.user.update({
      where: { id: user.id },
      data: { token_version: 1 },
    });
    expect(await read()).toBeNull();
  });
  it("delivers a single-use login code to the local test mailbox", async () => {
    const user = await signup();
    await users.update(user.id, { password: "local-hash" });
    const mail = mockMailProvider();
    const login = new LoginCode(
      new PrismaLoginChallenge(),
      users,
      mail,
      mockAppConfig(),
    );
    const { challengeId } = await login.send(user);
    const sent = mail.send.mock.calls[0]![0]!;
    expect(sent.to).toBe(user.email);
    const pin = sent.text.match(/\b\d{6}\b/)![0];
    expect(sent.html).toContain(pin);
    expect((await login.verify(challengeId, pin)).id).toBe(user.id);
    await expect(login.verify(challengeId, pin)).rejects.toThrow();
  });
  it("revokes a failed invitation and accepts only the replacement delivered locally", async () => {
    const owner = await signup(),
      invitee = await signup();
    const mail = mockMailProvider();
    const service = new SendInvitationUseCase(team, mail, mockAppConfig());
    const send = () =>
      service.execute(
        { accountId: owner.accountId, userId: owner.id },
        { email: invitee.email, role: "USER", features: ["CONTACTS"] },
      );
    mail.send.mockRejectedValueOnce(new Error("unavailable"));
    await expect(send()).rejects.toThrow();
    const token = (index: number) =>
      mail.send.mock.calls[index]![0]!.text.split("#invite=")[1]!;
    await expect(team.accept(invitee.id, token(0))).rejects.toThrow();
    await send();
    expect(token(1)).not.toBe(token(0));
    expect(await team.accept(invitee.id, token(1))).toEqual({
      accountId: owner.accountId,
    });
  });

  it("pages invitation and member streams without repeating a finished stream", async () => {
    const owner = await signup();
    const actor = { userId: owner.id, accountId: owner.accountId };
    await prisma.account_invite.createMany({
      data: Array.from({ length: 51 }, () => ({
        id: randomUUID(),
        account_id: actor.accountId,
        email: randomUUID() + "@example.org",
        invited_by: actor.userId,
        token_hash: randomUUID(),
        expires_at: new Date(Date.now() + 90000),
      })),
    });
    const a = await team.list(actor, { limit: 20 });
    const b = await team.list(actor, { ...a.next, limit: 20 });
    const c = await team.list(actor, { ...b.next, limit: 20 });
    const pages = [a, b, c].map((p) => [...p.members, ...p.invitations]);
    expect(pages.map((p) => p.length)).toEqual([20, 20, 12]);
    expect(new Set(pages.flat().map((row) => row.id)).size).toBe(52);
    expect(c.next).toBeNull();
    const single = await team.list(actor, { limit: 1 });
    expect(single.members).toHaveLength(1);
    expect(single.invitations).toHaveLength(0);
    expect(
      (await team.list(actor, { ...single.next, limit: 1 })).invitations,
    ).toHaveLength(1);
    const first = await team.list(actor);
    expect(first.members).toHaveLength(1);
    expect(first.invitations).toHaveLength(20);
    const second = await team.list(actor, first.next!);
    const last = await team.list(actor, second.next!);
    expect(second.members).toEqual([]);
    expect(last.members).toEqual([]);
    expect(last.next).toBeNull();
    const byName = await team.list(actor, { search: "SpEc" });
    expect(byName.members).toHaveLength(1);
    expect(byName.invitations).toHaveLength(0);
    const invitation = last.invitations[0]!;
    const byEmail = await team.list(actor, {
      search: invitation.email.toUpperCase(),
    });
    expect(byEmail.invitations).toEqual([invitation]);
    expect(byEmail.members).toEqual([]);
    expect(byEmail.next).toBeNull();
    expect((await team.list(actor, { search: "%" })).members).toHaveLength(0);
    expect(
      new Set(
        [first, second, last].flatMap((page) =>
          page.invitations.map((invite) => invite.id),
        ),
      ).size,
    ).toBe(51);
  });
  it("keeps database feature keys aligned with the public catalog", async () => {
    const catalog = await prisma.feature.findMany();
    expect(catalog.map(({ key }) => key).sort()).toEqual(
      [...PLATFORM_FEATURES].sort(),
    );
  });
  it("creates only a pending identity for a new invitee", async () => {
    const owner = await signup(),
      token = randomUUID(),
      email = randomUUID() + "@example.com";
    await team.invite(
      { accountId: owner.accountId, userId: owner.id },
      { email, features: ["INBOX"], role: "USER" },
      token,
    );
    const user = await signup(token, email);
    expect(user.accountId).toBe(owner.accountId);
    expect(
      await prisma.account_membership.count({ where: { user_id: user.id } }),
    ).toBe(0);
    await team.accept(user.id, token);
    expect(
      await prisma.account_membership.count({ where: { user_id: user.id } }),
    ).toBe(1);
  });
  it("prevents cross-account redemption, races and stale permissions", async () => {
    const owner = await signup(),
      user = await signup(),
      token = randomUUID();
    const actor = { userId: owner.id, accountId: owner.accountId };
    await team.invite(
      actor,
      { email: user.email, features: ["CONTACTS"], role: "USER" },
      token,
    );
    await expect(team.accept(owner.id, token)).rejects.toThrow();
    const claims = await Promise.allSettled([
      team.accept(user.id, token),
      team.accept(user.id, token),
    ]);
    expect(claims.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(team.list({ ...actor, userId: user.id })).rejects.toThrow();
    const id = randomUUID(),
      hash = randomUUID(),
      expiry = new Date(Date.now() + 90000);
    await users.setTokenData(user.id, {
      sessionId: id,
      tokenVersion: 0,
      tokenExpiresAt: expiry,
      refreshTokenHash: hash,
      refreshTokenExpiresAt: expiry,
    });
    const read = () => sessions.read(id, user.id, 0);
    expect((await read())?.accounts).toHaveLength(2);
    expect((await read())?.active).toBeUndefined();
    expect(await sessions.select(id, user.id, randomUUID())).toBe(false);
    expect(await sessions.select(id, user.id, actor.accountId)).toBe(true);
    expect((await read())?.active?.features).toEqual(["CONTACTS"]);
    const rotated = await Promise.all([
      sessions.rotate(hash, randomUUID(), expiry),
      sessions.rotate(hash, randomUUID(), expiry),
    ]);
    expect(rotated.filter(Boolean)).toHaveLength(1);
    await prisma.account_feature.delete({
      where: {
        account_id_key: { account_id: actor.accountId, key: "CONTACTS" },
      },
    });
    expect((await read())?.active?.features).toEqual([]);
    const member = await prisma.account_membership.findUniqueOrThrow({
      where: {
        account_id_user_id: { account_id: actor.accountId, user_id: user.id },
      },
    });
    await team.change(actor, member.id, "REMOVE", "USER", []);
    expect((await read())?.active).toBeUndefined();
  });

  it("a message saved in a chat of who is leaving waits for nobody", async () => {
    const owner = await signup(),
      member = await signup();
    const { accountId } = owner;
    const { id } = await prisma.account_membership.create({
      data: { account_id: accountId, user_id: member.id, role: "USER" },
    });
    const { id: deviceId } = await prisma.device.create({
      data: { account_id: accountId, name: "d", signing_secret: "s" },
    });
    const chat = await addWhatsAppChat({ accountId, deviceId }, "1@lid", {
      assignee_user_id: member.id,
    });
    let leaving!: Promise<void>;
    await prisma.$transaction(async (tx) => {
      // A message takes its chat first, and its event refers to the account.
      await tx.$executeRaw`SELECT 1 FROM chat WHERE id = ${chat.id} FOR UPDATE`;
      leaving = team.change(
        { userId: owner.id, accountId },
        id,
        "REMOVE",
        "USER",
        [],
      );
      await vi.waitFor(async () => {
        const [row] = await prisma.$queryRaw<{ waiting: number }[]>`
          SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'`;
        expect(row!.waiting).toBeGreaterThan(0);
      }, 4_000);
      await tx.account_event.create({
        data: {
          id: randomUUID(),
          account_id: accountId,
          type: "chat.message_received",
          chat_id: chat.id,
          source: "system",
          payload: {},
          occurred_at: new Date(),
        },
      });
    });
    await leaving;
    expect(
      await prisma.chat.findUniqueOrThrow({ where: { id: chat.id } }),
    ).toMatchObject({ assignee_user_id: null });
  });

  it("closes more than a page of memberships without affecting an unrelated account", async () => {
    const member = await signup();
    const other = await signup();
    const ids = Array.from({ length: 101 }, () => randomUUID());
    accountIds.push(...ids);
    await prisma.account.createMany({
      data: ids.map((id) => ({ id, name: "seat" })),
    });
    await prisma.account_membership.createMany({
      data: ids.map((account_id) => ({ account_id, user_id: member.id })),
    });
    await users.softDelete(member.id);
    expect(
      await prisma.account_membership.count({
        where: { user_id: member.id, deleted_at: null },
      }),
    ).toBe(0);
    expect(
      await prisma.account.count({
        where: { id: { in: [other.accountId, ...ids] }, deleted_at: null },
      }),
    ).toBe(102);
  });

  it("requires transfer before closing a shared account and keeps its new owner active", async () => {
    const owner = await signup(),
      member = await signup(),
      token = randomUUID();
    const actor = { userId: owner.id, accountId: owner.accountId };
    await team.invite(
      actor,
      { email: member.email, role: "USER", features: ["CONTACTS"] },
      token,
    );
    await team.accept(member.id, token);
    await expect(users.softDelete(owner.id)).rejects.toThrow(
      "Transfer ownership",
    );
    const seat = await prisma.account_membership.findFirstOrThrow({
      where: { account_id: owner.accountId, user_id: member.id },
    });
    await team.change(actor, seat.id, "TRANSFER", "ADMIN", []);
    await users.softDelete(owner.id);
    const list = await team.list({ ...actor, userId: member.id });
    expect(list.members).toMatchObject([
      { id: seat.id, is_owner: true, role: "ADMIN" },
    ]);
    await users.softDelete(member.id);
    expect(
      await prisma.account_feature.count({
        where: { account_id: owner.accountId },
      }),
    ).toBe(0);
  });
});
