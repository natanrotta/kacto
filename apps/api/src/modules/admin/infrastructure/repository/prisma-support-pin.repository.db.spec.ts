import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { noTestDatabase } from "@test/database";
import { PrismaSupportPinRepository } from "./prisma-support-pin.repository";

describe.skipIf(noTestDatabase)("support_login_pin", () => {
  const store = new PrismaSupportPinRepository();
  const userId = randomUUID();
  const pin = (challengeId = randomUUID(), pinHash = "digest") => ({
    challengeId,
    userId,
    binding: "binding",
    pinHash,
  });
  const age = (seconds: number, column: "created_at" | "expires_at") =>
    column === "created_at"
      ? prisma.$executeRaw`UPDATE support_login_pin SET created_at = created_at - ${seconds} * interval '1 second' WHERE user_id = ${userId}`
      : prisma.$executeRaw`UPDATE support_login_pin SET expires_at = expires_at - ${seconds} * interval '1 second' WHERE user_id = ${userId}`;
  afterEach(async () => {
    await prisma.support_login_pin.deleteMany({ where: { user_id: userId } });
  });

  it("keeps one PIN per user and refuses a second send inside the cooldown", async () => {
    const first = pin();
    expect(await store.replace(first)).toBe(true);
    expect(await store.replace(pin())).toBe(false);
    expect(await store.find(first.challengeId)).toEqual({
      userId,
      binding: "binding",
    });
    await age(61, "expires_at");
    const second = pin();
    expect(await store.replace(second)).toBe(true);
    expect(await store.find(first.challengeId)).toBeNull();
    expect(
      await prisma.support_login_pin.count({ where: { user_id: userId } }),
    ).toBe(1);
  });

  it("rotates on a resend only after the cooldown and near the Google step", async () => {
    const first = pin();
    await store.replace(first);
    expect(await store.replace(pin(), first.challengeId)).toBe(false);
    await age(61, "expires_at");
    expect(
      await store.replace({ ...pin(), binding: "other" }, first.challengeId),
    ).toBe(false);
    const second = pin();
    expect(await store.replace(second, first.challengeId)).toBe(true);
    await age(61, "expires_at");
    await age(301, "created_at");
    expect(await store.replace(pin(), second.challengeId)).toBe(false);
  });

  it("uses a PIN once and stops answering after five guesses", async () => {
    const first = pin();
    await store.replace(first);
    expect(await store.consume(first.challengeId, "wrong")).toBe(false);
    expect(await store.consume(first.challengeId, "digest")).toBe(true);
    expect(await store.consume(first.challengeId, "digest")).toBe(false);
    expect(await store.find(first.challengeId)).toBeNull();

    await prisma.support_login_pin.deleteMany({ where: { user_id: userId } });
    const second = pin();
    await store.replace(second);
    for (let guess = 0; guess < 5; guess++)
      expect(await store.consume(second.challengeId, "wrong")).toBe(false);
    expect(await store.consume(second.challengeId, "digest")).toBe(false);
  });

  it("accepts one of two concurrent correct guesses", async () => {
    const first = pin();
    await store.replace(first);
    const results = await Promise.all([
      store.consume(first.challengeId, "digest"),
      store.consume(first.challengeId, "digest"),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("ignores an expired PIN", async () => {
    const first = pin();
    await store.replace(first);
    await age(301, "expires_at");
    expect(await store.find(first.challengeId)).toBeNull();
    expect(await store.consume(first.challengeId, "digest")).toBe(false);
  });

  it("voids a discarded PIN and lets the next send through at once", async () => {
    const first = pin();
    await store.replace(first);
    await store.consume(first.challengeId, "wrong");
    await store.discard(first.challengeId);
    expect(await store.find(first.challengeId)).toBeNull();
    expect(await store.consume(first.challengeId, "digest")).toBe(false);
    expect(await store.replace(pin())).toBe(true);
    const row = await prisma.support_login_pin.findUniqueOrThrow({
      where: { user_id: userId },
    });
    expect(row.failures).toBe(1);
  });

  it("locks the sign-in after fifteen wrong guesses across PINs", async () => {
    let current = pin();
    await store.replace(current);
    for (let guess = 1; guess <= 15; guess++) {
      expect(await store.consume(current.challengeId, "wrong")).toBe(false);
      if (guess % 5 === 0 && guess < 15) {
        await age(61, "expires_at");
        const next = pin();
        expect(await store.replace(next, current.challengeId)).toBe(true);
        current = next;
      }
    }
    await age(301, "expires_at");
    expect(await store.replace(pin())).toBe(false);

    await prisma.$executeRaw`UPDATE support_login_pin SET locked_until = now() - interval '1 second' WHERE user_id = ${userId}`;
    const fresh = pin();
    expect(await store.replace(fresh)).toBe(true);
    expect(await store.consume(fresh.challengeId, "digest")).toBe(true);
  });

  it("forgets the wrong guesses once the PIN is accepted", async () => {
    const first = pin();
    await store.replace(first);
    await store.consume(first.challengeId, "wrong");
    expect(await store.consume(first.challengeId, "digest")).toBe(true);
    const row = await prisma.support_login_pin.findUniqueOrThrow({
      where: { user_id: userId },
    });
    expect(row.failures).toBe(0);
    expect(row.locked_until).toBeNull();
  });
});
