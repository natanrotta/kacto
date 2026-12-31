import { noTestDatabase } from "@test/database";
import { prisma } from "@core/database/prisma/prisma-client";
import { sampleCapacity } from "./bulk-recovery";
import { randomUUID } from "node:crypto";

it.skipIf(noTestDatabase)(
  "reacts to peer latency and pool starvation, then recovers one lane after health stabilizes",
  async () => {
    const rollback = new Error("rollback fixture");
    await expect(
      prisma.$transaction(async (tx) => {
        const peer = randomUUID();
        const state = () =>
          tx.bulk_executor.findUniqueOrThrow({ where: { id: 1 } });
        const start = Date.now();
        await tx.$executeRaw`INSERT INTO crm_channel_pressure VALUES(${peer}::uuid,now(),2500,120,7)`;
        expect(
          await sampleCapacity(tx, await state(), 100, new Date(start)),
        ).toBe(0);
        await tx.$executeRaw`UPDATE crm_channel_pressure SET free=0,received_ms=50 WHERE replica=${peer}::uuid`;
        expect(
          await sampleCapacity(tx, await state(), 100, new Date(start + 60000)),
        ).toBe(0);
        await tx.$executeRaw`UPDATE crm_channel_pressure SET sampled_at=now()-interval '20 seconds' WHERE replica=${peer}::uuid`;
        expect(
          await sampleCapacity(tx, await state(), 100, new Date(start + 65000)),
        ).toBe(0);
        expect(
          await sampleCapacity(
            tx,
            await state(),
            100,
            new Date(start + 120000),
          ),
        ).toBe(1);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  },
);
