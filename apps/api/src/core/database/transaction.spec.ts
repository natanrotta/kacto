import { Prisma } from "@generated/prisma/client";
import { isDeadlock, mapPrismaError } from "./prisma/prisma-error-mapper";
import { DatabaseUnavailableError } from "@shared/error";
import { retryDeadlock, retryAdmission } from "./transaction";

const raw = (originalCode: string) =>
  new Prisma.PrismaClientKnownRequestError("Raw query failed", {
    code: "P2010",
    clientVersion: "test",
    meta: {
      driverAdapterError: {
        name: "DriverAdapterError",
        cause: { originalCode, kind: "postgres" },
      },
    },
  });

describe("retryDeadlock", () => {
  it("tells a deadlock, as a raw query or as Prisma's write conflict", () => {
    expect(isDeadlock(raw("40P01"))).toBe(true);
    expect(isDeadlock(raw("40001"))).toBe(true);
    expect(
      isDeadlock(
        new Prisma.PrismaClientKnownRequestError("conflict", {
          code: "P2034",
          clientVersion: "test",
        }),
      ),
    ).toBe(true);
    // As a repository answers it, inside somebody else's transaction.
    expect(isDeadlock(mapPrismaError(raw("40P01")))).toBe(true);
    expect(isDeadlock(mapPrismaError(raw("57014")))).toBe(false);
    expect(isDeadlock(raw("23505"))).toBe(false);
    expect(isDeadlock(new Error("boom"))).toBe(false);
  });

  it("runs a deadlocked transaction again, until it goes through", async () => {
    const run = vi
      .fn()
      .mockRejectedValueOnce(raw("40P01"))
      .mockResolvedValueOnce("done");
    expect(await retryDeadlock(run)).toBe("done");
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("gives up after three deadlocks, and never retries another error", async () => {
    const deadlocked = vi.fn().mockRejectedValue(raw("40P01"));
    await expect(retryDeadlock(deadlocked)).rejects.toThrow("Raw query failed");
    expect(deadlocked).toHaveBeenCalledTimes(3);

    const unique = vi.fn().mockRejectedValue(raw("23505"));
    await expect(retryDeadlock(unique)).rejects.toThrow();
    expect(unique).toHaveBeenCalledTimes(1);
  });
});

describe("transaction admission", () => {
  const busy = () =>
    new Prisma.PrismaClientKnownRequestError("pool busy", {
      code: "P2028",
      clientVersion: "test",
    });
  it("retries a wait for a connection before work starts", async () => {
    const attempt = vi
      .fn()
      .mockRejectedValueOnce(busy())
      .mockResolvedValue("done");
    await expect(retryAdmission(attempt)).resolves.toBe("done");
    expect(attempt).toHaveBeenCalledTimes(2);
  });
  it("bounds the wait and reports pressure after two failures", async () => {
    const attempt = vi.fn().mockRejectedValue(busy());
    await expect(retryAdmission(attempt)).rejects.toBeInstanceOf(
      DatabaseUnavailableError,
    );
    expect(attempt).toHaveBeenCalledTimes(2);
  });
  it("never replays a callback after work started or a permanent failure", async () => {
    const attempt = vi.fn(async (started: () => void) => {
      started();
      throw busy();
    });
    await expect(retryAdmission(attempt)).rejects.toThrow("pool busy");
    expect(attempt).toHaveBeenCalledOnce();
    const invalid = vi.fn().mockRejectedValue(raw("23505"));
    await expect(retryAdmission(invalid)).rejects.toThrow();
    expect(invalid).toHaveBeenCalledOnce();
  });
});
