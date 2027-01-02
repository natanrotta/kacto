import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { noTestDatabase, seedDevice, type SeededDevice } from "@test/database";
import { purgeTurn } from "@modules/account/infrastructure/repository/trash-purge";
import { ErrorCodes, ForbiddenError, NotFoundError } from "@shared/error";
import type { CalendarActor } from "../../domain/repository/calendar-repository.interface";
import {
  digest,
  prepareInvitation,
} from "../../application/service/calendar-invite";
import { PrismaCalendarRepository } from "./prisma-calendar.repository";
import { currentCalendarMail } from "./calendar-mail";

describe.skipIf(noTestDatabase)("calendar reservations", () => {
  const repo = new PrismaCalendarRepository();
  let db: SeededDevice,
    admin: CalendarActor,
    user: CalendarActor,
    contactId: string;
  const day = "2090-02-01";
  const event = {
    day,
    start: "09:00",
    duration: 30,
    userId: null,
    title: "Review",
    status: "scheduled" as const,
  };
  const range = { from: day, to: day };
  async function person(role: "ADMIN" | "USER", account_id = db.accountId) {
    const row = await prisma.user.create({
      data: {
        account_id,
        email: randomUUID() + "@example.com",
        name: role,
        memberships: { create: { account_id, role } },
      },
      include: { memberships: true },
    });
    if (role === "USER")
      await prisma.account_membership_feature.createMany({
        data: ["CALENDAR", "CONTACTS"].map((key) => ({
          account_id,
          membership_id: row.memberships[0]!.id,
          key,
        })),
      });
    return {
      accountId: account_id,
      userId: row.id,
      admin: role === "ADMIN",
      contacts: true,
      pipeline: false,
    };
  }
  beforeEach(async () => {
    db = await seedDevice();
    const account_id = db.accountId;
    await prisma.account_feature.createMany({
      data: ["CONTACTS", "CALENDAR"].map((key) => ({ account_id, key })),
      skipDuplicates: true,
    });
    admin = await person("ADMIN");
    user = await person("USER");
    const contact = await prisma.contact.create({
      data: {
        account_id,
        name: "Ana",
        email: "ana@example.com",
        source: "MANUAL",
      },
    });
    contactId = contact.id;
  });
  afterEach(() => db.remove());
  it("preserves the chosen color when moving a booking and lets its creator change it", async () => {
    const first = await repo.save(user, { ...event, color: "teal" });
    const moved = await repo.save(
      user,
      { ...event, version: 1, start: "10:00" },
      first.event.id,
    );
    expect(moved.event.color).toBe("teal");
    const edited = await repo.save(
      user,
      { ...event, version: 2, color: "violet" },
      first.event.id,
    );
    expect(edited.event.color).toBe("violet");
  });
  it("isolates deletion, checks the creator and version, revokes invitations and releases time", async () => {
    const account = await repo.save(admin, event);
    await expect(repo.remove(user, account.event.id, 1)).rejects.toThrow(
      ForbiddenError,
    );
    const other = await seedDevice();
    try {
      await prisma.account_feature.createMany({
        data: [{ account_id: other.accountId, key: "CALENDAR" }],
        skipDuplicates: true,
      });
      const outsider = await person("ADMIN", other.accountId);
      await expect(repo.remove(outsider, account.event.id, 1)).rejects.toThrow(
        NotFoundError,
      );
    } finally {
      await other.remove();
    }
    await expect(repo.remove(admin, account.event.id, 2)).rejects.toMatchObject(
      { code: ErrorCodes.CALENDAR_CHANGED },
    );
    await repo.remove(admin, account.event.id, 1);
    const personal = { ...event, contactId, userId: user.userId };
    const first = await repo.save(
      user,
      personal,
      undefined,
      prepareInvitation(
        personal,
        "https://example.com",
        { send: vi.fn() },
        "pt-BR",
      ),
    );
    await repo.remove(admin, first.event.id, 1);
    expect(await repo.confirmInternal(first.invitation!.hash)).toBe(false);
    await expect(repo.get(user, first.event.id)).rejects.toThrow(NotFoundError);
    const next = await repo.save(user, personal);
    await repo.remove(user, next.event.id, 1);
    expect((await repo.list(user, range)).events).toHaveLength(0);
  });
  it("admits just one concurrent overlapping booking and leaves the next minute available", async () => {
    const input = { ...event, userId: user.userId };
    const results = await Promise.allSettled([
      repo.save(user, input),
      repo.save(user, { ...input, start: "09:05" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { code: ErrorCodes.CALENDAR_OCCUPIED },
    });
    const [saved] = (await repo.list(user, range)).events;
    expect(saved).toBeDefined();
    const start = saved!.start === "09:00" ? "09:30" : "09:35";
    await repo.save(user, { ...input, start });
    await repo.save(
      user,
      { ...input, start: saved!.start, version: 1, status: "cancelled" },
      saved!.id,
    );
    await repo.save(user, { ...input, start: saved!.start });
    await expect(
      repo.save(user, { ...input, version: 1 }, saved!.id),
    ).rejects.toMatchObject({ code: ErrorCodes.CALENDAR_CHANGED });
  });
  it("pages linked events across months by descending time and id, within the default calendars", async () => {
    const linked = { ...event, contactId };
    const own = await repo.save(user, {
      ...linked,
      day: "2090-06-01",
      userId: user.userId,
    });
    const other = await repo.save(admin, { ...linked, userId: admin.userId });
    await repo.save(admin, event);
    const removed = await repo.save(admin, linked);
    await repo.remove(admin, removed.event.id, 1);
    const tied: string[] = [];
    for (let i = 0; i < 20; i++) {
      tied.push((await repo.save(admin, linked)).event.id);
    }
    const first = await repo.list(user, { contactId });
    expect(first.events).toHaveLength(20);
    expect(first.nextCursor).toBeTruthy();
    const cursor = first.nextCursor!;
    const last = await repo.list(user, { contactId, cursor });
    expect(last.nextCursor).toBeNull();
    expect([...first.events, ...last.events].map((e) => e.id)).toEqual([
      own.event.id,
      ...tied.sort().reverse(),
    ]);
    await expect(
      repo.list(user, { contactId: randomUUID(), cursor }),
    ).rejects.toMatchObject({ code: ErrorCodes.BAD_REQUEST });
    expect(
      (await repo.list(admin, { contactId })).events.map((e) => e.id),
    ).toEqual([other.event.id]);
    expect(
      (await repo.list({ ...user, accountId: randomUUID() }, { contactId }))
        .events,
    ).toEqual([]);
    await prisma.contact.update({
      where: { id: contactId, account_id: db.accountId },
      data: { deleted_at: new Date() },
    });
    expect((await repo.list(user, { contactId })).events).toEqual([]);
  });
  it("separates calendars and gives an anonymous contact warning without blocking other users or the account", async () => {
    const shared = await repo.save(admin, { ...event, contactId });
    await repo.save(admin, event);
    await repo.save(admin, { ...event, userId: admin.userId, contactId });
    const personal = await repo.save(user, {
      ...event,
      userId: user.userId,
      contactId,
    });
    expect(personal.contactBusy).toBe(true);
    expect((await repo.list(user, range)).events).toHaveLength(3);
    expect((await repo.list(admin, range)).events).toHaveLength(1);
    expect(
      (await repo.list(admin, { ...range, team: true })).events,
    ).toHaveLength(2);
    expect(
      (await repo.list(admin, { ...range, team: true, account: true })).events,
    ).toHaveLength(4);
    expect(
      (
        await repo.list(admin, {
          ...range,
          account: true,
          userIds: [user.userId!],
        })
      ).events,
    ).toHaveLength(3);
    await expect(
      repo.save(user, { ...event, version: 1 }, shared.event.id),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      repo.get({ ...admin, accountId: randomUUID() }, shared.event.id),
    ).rejects.toThrow(NotFoundError);
    expect(
      await repo.get({ ...user, contacts: false }, shared.event.id),
    ).toMatchObject({
      editable: false,
      contactId: null,
      contactName: null,
      hasEmail: false,
    });
    await expect(
      repo.save(user, { ...event, contactId: randomUUID() }),
    ).rejects.toThrow(NotFoundError);
  });
  it("persists only the current invitation, atomically confirms once and invalidates dated links", async () => {
    const input = { ...event, title: "<Demo>", contactId, userId: user.userId };
    const deferred = {
      prepare: () => ({ id: randomUUID(), payload: "encrypted" }),
      wake: vi.fn(),
    };
    const invite = prepareInvitation(
      input,
      "https://example.com",
      { send: vi.fn(), deferred },
      "pt-BR",
    );
    const first = await repo.save(user, input, undefined, invite);
    const id = first.event.id;
    const mail = first.invitation!;
    expect(mail.mail.html).not.toContain("<Demo>");
    expect(mail.mail.text).toContain("/calendar/confirm#");
    const intent = mail.intent!;
    expect(await currentCalendarMail(intent.id, mail.mail.to)).toBe(true);
    expect(
      await prisma.mail_outbox.count({
        where: { id: intent.id, resource_id: id, kind: "calendar" },
      }),
    ).toBe(1);
    const renewed = await repo.save(user, { ...input, version: 1 }, id, invite);
    expect(await currentCalendarMail(intent.id, mail.mail.to)).toBe(false);
    expect(await repo.confirmInternal(mail.hash)).toBe(false);
    const token = /confirm#([a-zA-Z0-9_-]{43})/.exec(
      renewed.invitation!.mail.text,
    )![1]!;
    const confirm = () => repo.confirmInternal(digest(token));
    expect((await Promise.all([confirm(), confirm()])).sort()).toEqual([
      false,
      true,
    ]);
    expect(await repo.get(user, id)).toMatchObject({
      status: "confirmed",
      version: 3,
      invited: false,
    });
    const moved = await repo.save(user, { ...input, version: 3 }, id, invite);
    await repo.save(user, { ...input, version: 4, start: "11:00" }, id);
    expect(await repo.confirmInternal(moved.invitation!.hash)).toBe(false);
  });
  it("warns the second simultaneous booking for one contact on two calendars", async () => {
    const results = await Promise.all(
      [user, admin].map((actor) =>
        repo.save(actor, { ...event, userId: actor.userId, contactId }),
      ),
    );
    expect(results.map((r) => r.contactBusy).sort()).toEqual([false, true]);
  });
  it("returns personal default durations only to permitted calendars", async () => {
    await repo.configure(db.accountId, user.userId!, {
      scope: "personal",
      hours: {
        duration: 20,
        windows: [{ weekday: 1, start: "08:00", end: "09:00" }],
      },
    });
    expect((await repo.members(admin)).members).toContainEqual(
      expect.objectContaining({ id: user.userId, duration: 20 }),
    );
    expect((await repo.members(user)).members).toHaveLength(1);
  });
  it("follows the surviving contact on merge, revokes the old invite and still allows cancelling", async () => {
    const primary = await prisma.contact.create({
      data: {
        account_id: db.accountId,
        name: "Primary",
        email: "primary@example.com",
        source: "MANUAL",
      },
    });
    const input = { ...event, contactId };
    const invitation = prepareInvitation(
      input,
      "https://example.com",
      { send: vi.fn() },
      "pt-BR",
    );
    const saved = await repo.save(user, input, undefined, invitation);
    await prisma.$executeRaw`SELECT merge_contacts(${contactId},${primary.id},NULL)`;
    const linked = await repo.get(user, saved.event.id);
    expect(linked).toMatchObject({
      contactId: primary.id,
      version: 2,
      invited: false,
    });
    expect(await repo.confirmInternal(saved.invitation!.hash)).toBe(false);
    await repo.save(
      user,
      { ...input, contactId: primary.id, version: 2, status: "cancelled" },
      linked.id,
    );
  });
  it("keeps events through membership cleanup and refuses writes from a removed seat", async () => {
    const { event: saved } = await repo.save(user, {
      ...event,
      userId: user.userId,
    });
    await prisma.account_membership.updateMany({
      where: { account_id: db.accountId, user_id: user.userId! },
      data: { deleted_at: new Date("2020-01-01"), deletion_id: randomUUID() },
    });
    await prisma.$executeRaw`INSERT INTO crm_purge_pilot(account_id) VALUES (${db.accountId})`;
    expect(await purgeTurn("member", db.accountId)).toBe(false);
    expect(await repo.get(admin, saved.id)).toMatchObject({
      id: saved.id,
      userName: null,
    });
    await expect(repo.save(user, event)).rejects.toThrow(ForbiddenError);
  });
});
