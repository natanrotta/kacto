import { noTestDatabase } from "@test/database";
import { measureRequest, operationContext } from "../../operation-context";
import { prisma } from "./prisma-client";

it.skipIf(noTestDatabase)(
  "counts direct and transactional queries only in the originating request",
  async () => {
    const counts = await Promise.all(
      [1, 2].map(async (n) => {
        const source = { requestId: String(n) };
        const count = measureRequest(source);
        await operationContext.run(source, async () => {
          await prisma.$queryRaw`SELECT 1`;
          await prisma.$transaction(async (tx) => {
            for (let i = 0; i < n; i++) await tx.$queryRaw`SELECT 1`;
          });
        });
        return count.sqlCalls;
      }),
    );
    expect(counts).toEqual([2, 3]);
  },
);
