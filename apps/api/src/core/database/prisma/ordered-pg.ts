import { channels } from "../channel-pressure";
import { env } from "../../config";
import { recordSqlCall } from "../../operation-context";
import { PrismaPg } from "@prisma/adapter-pg";

// Prisma may fan out relation queries inside a transaction. Each transaction
// owns one pg connection, which accepts one command at a time.
export class OrderedPg extends PrismaPg {
  override async connect(): ReturnType<PrismaPg["connect"]> {
    const adapter = await super.connect();
    channels.watch(adapter.underlyingDriver(), env.DATABASE_POOL_MAX);
    const read = adapter.queryRaw.bind(adapter);
    const write = adapter.executeRaw.bind(adapter);
    adapter.queryRaw = (sql) => {
      recordSqlCall();
      return read(sql);
    };
    adapter.executeRaw = (sql) => {
      recordSqlCall();
      return write(sql);
    };
    const start = adapter.startTransaction.bind(adapter);
    adapter.startTransaction = async (isolation) => {
      const tx = await start(isolation);
      let ready = Promise.resolve();
      const enqueue = <T>(command: () => Promise<T>) => {
        const result = ready.then(command);
        ready = result.then(
          () => undefined,
          () => undefined,
        );
        return result;
      };
      const query = tx.queryRaw.bind(tx);
      const execute = tx.executeRaw.bind(tx);
      const commit = tx.commit.bind(tx);
      const rollback = tx.rollback.bind(tx);
      let ended = false;
      tx.queryRaw = (sql) => {
        recordSqlCall();
        return enqueue(() => query(sql));
      };
      tx.executeRaw = (sql) => {
        if (
          !/^(?:BEGIN|ROLLBACK|COMMIT|SAVEPOINT|RELEASE SAVEPOINT|SET TRANSACTION)\b/i.test(
            sql.sql,
          )
        )
          recordSqlCall();
        return enqueue(async () => {
          const result = await execute(sql);
          if (/^\s*(?:COMMIT|ROLLBACK)\s*;?\s*$/i.test(sql.sql)) ended = true;
          return result;
        });
      };
      tx.commit = () => enqueue(commit);
      // If maxWait elapsed before BEGIN finished, Prisma calls rollback()
      // directly. adapter-pg only releases the connection in that method.
      tx.rollback = () =>
        enqueue(async () => {
          try {
            if (!ended)
              await execute({ sql: "ROLLBACK", args: [], argTypes: [] });
          } catch (error) {
            // adapter-pg owns the PoolClient. Mark this one for disposal
            // before its cleanup invokes release() without an error.
            const { client } = tx as typeof tx & {
              client: import("pg").PoolClient;
            };
            const release = client.release;
            client.release = () => release(true);
            throw error;
          } finally {
            await rollback();
          }
        });
      return tx;
    };
    return adapter;
  }
}
