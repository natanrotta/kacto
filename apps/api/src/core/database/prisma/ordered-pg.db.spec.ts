import { env } from "@core/config";
import { noTestDatabase } from "@test/database";
import { OrderedPg } from "./ordered-pg";

it.skipIf(noTestDatabase)(
  "rolls back an abandoned BEGIN before reusing the only connection",
  async () => {
    const adapter = await new OrderedPg({
      connectionString: env.DATABASE_URL,
      max: 1,
    }).connect();
    const raw = (sql: string) => ({ sql, args: [], argTypes: [] });
    try {
      const tx = await adapter.startTransaction();
      await tx.executeRaw(
        raw("SET LOCAL application_name='abandoned_transaction'"),
      );
      await tx.rollback();
      const result = await adapter.queryRaw(
        raw("SELECT current_setting('application_name')"),
      );
      expect(result.rows[0]?.[0]).not.toBe("abandoned_transaction");
      const next = await adapter.startTransaction();
      await next.executeRaw(raw("SAVEPOINT nested"));
      await next.executeRaw(raw("ROLLBACK TO SAVEPOINT nested"));
      await next.executeRaw(raw("ROLLBACK"));
      await next.rollback();
    } finally {
      await adapter.dispose();
    }
  },
);

it.skipIf(noTestDatabase)(
  "discards a client if the abandoned rollback cannot reach the database",
  async () => {
    const adapter = await new OrderedPg({
      connectionString: env.DATABASE_URL,
      max: 1,
    }).connect();
    try {
      const pool = adapter.underlyingDriver();
      const transaction = await adapter.startTransaction();
      const { client } = transaction as typeof transaction & {
        client: { query: (...args: unknown[]) => Promise<unknown> };
      };
      const query = vi.spyOn(client, "query").mockImplementationOnce(() => {
        throw new Error("connection lost");
      });
      await expect(transaction.rollback()).rejects.toThrow();
      query.mockRestore();
      expect(pool.totalCount).toBe(0);
      const next = await adapter.startTransaction();
      await next.rollback();
    } finally {
      await adapter.dispose();
    }
  },
);
