import { Prisma } from "@generated/prisma/client";
import { injectable } from "tsyringe";
import type { HistorySyncProgressDTO } from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import {
  HistorySync,
  type HistorySyncProps,
} from "@modules/devices/domain/entity/history-sync.entity";
import type {
  HistoryChat,
  IHistorySyncsRepository,
} from "@modules/devices/domain/repository/history-syncs-repository.interface";
import type { HistorySyncStatus } from "@modules/devices/domain/value-object/history-sync";

/** The dashboards' channel (`pg-live-events.listener.ts`). */
const LIVE_EVENTS = "live_events";

interface PairingRow {
  device_id: string;
  account_id: string;
  name: string;
  created_at: Date;
  sync_history: boolean;
  history_progress: number;
  history_progress_at: Date;
}

const PAIRING_COLUMNS = Prisma.sql`
  w.device_id, d.account_id, d.name, d.created_at, w.sync_history,
  w.history_progress, w.history_progress_at`;

/** Running while it is open and the phone still feeds it; then DONE when it
 *  reached 100 or the phone went quiet, CANCELED when it was turned off. */
const statusOf = (row: PairingRow, idleSince: Date): HistorySyncStatus => {
  if (row.history_progress >= 100) return "DONE";
  if (!row.sync_history) return "CANCELED";
  return row.history_progress_at < idleSince ? "DONE" : "RUNNING";
};

const toEntity = (row: PairingRow, idleSince: Date): HistorySync => {
  const status = statusOf(row, idleSince);
  return new HistorySync({
    id: row.device_id,
    accountId: row.account_id,
    deviceId: row.device_id,
    deviceName: row.name,
    trigger: "PAIRING",
    status,
    total: 100,
    done: Math.min(row.history_progress, 100),
    errorCode: null,
    createdAt: row.created_at,
    updatedAt: row.history_progress_at,
    startedAt: row.created_at,
    finishedAt: status === "RUNNING" ? null : row.history_progress_at,
  });
};

const run = async <T>(work: () => Promise<T>): Promise<T> => {
  try {
    return await work();
  } catch (error) {
    throw mapPrismaError(error);
  }
};

type ManualRow = { state: HistorySyncProps; expired: boolean };
function manual({ state, expired }: ManualRow) {
  for (const key of [
    "createdAt",
    "updatedAt",
    "startedAt",
    "finishedAt",
  ] as const) {
    const date = state[key];
    if (date) state[key] = new Date(date);
  }
  if (expired && ["RUNNING", "QUEUED"].includes(state.status)) {
    state.status = "FAILED";
    state.errorCode = "HISTORY_SYNC_UNAVAILABLE";
    state.finishedAt = state.updatedAt;
  }
  return state;
}
@injectable()
export class PrismaHistorySyncsRepository implements IHistorySyncsRepository {
  async reserveManual(props: HistorySyncProps, owner: string) {
    return run(async () => {
      const [row] = await prisma.$queryRaw<ManualRow[]>`
        INSERT INTO manual_history_sync AS old (device_id,account_id,id,owner_id,state,expires_at)
        SELECT id,account_id,${props.id},${owner},${JSON.stringify(props)}::jsonb,now()+interval '5 minutes'
        FROM device WHERE id=${props.deviceId} AND account_id=${props.accountId}
        ON CONFLICT(device_id) DO UPDATE SET id=excluded.id,owner_id=excluded.owner_id,state=excluded.state,expires_at=excluded.expires_at
        WHERE old.account_id=excluded.account_id AND
          (old.expires_at<=now() OR old.state->>'status' NOT IN ('QUEUED','RUNNING'))
        RETURNING state,false AS expired`;
      if (row) return manual(row);
      const existing = (await this.listManual(props.accountId)).find(
        (item) => item.deviceId === props.deviceId,
      );
      if (!existing) throw new Error("Device unavailable");
      return existing;
    });
  }

  async listManual(accountId: string) {
    return run(async () =>
      (
        await prisma.$queryRaw<ManualRow[]>`
      SELECT state,expires_at<=now() AS expired FROM manual_history_sync WHERE account_id=${accountId}
      ORDER BY state->>'createdAt' DESC`
      ).map(manual),
    );
  }

  async updateManual(
    accountId: string,
    id: string,
    owner: string | null,
    patch: Partial<HistorySyncProps>,
  ) {
    return run(async () => {
      const [row] = await prisma.$queryRaw<ManualRow[]>`
        UPDATE manual_history_sync SET state=state || ${JSON.stringify(patch)}::jsonb,expires_at=now()+interval '5 minutes'
        WHERE id=${id} AND account_id=${accountId} AND expires_at>now()
        AND state->>'status' IN ('QUEUED','RUNNING')
        AND ${owner === null ? Prisma.sql`${patch.status === "CANCELED"}` : Prisma.sql`owner_id=${owner}`}
        RETURNING state,false AS expired`;
      return row ? manual(row) : null;
    });
  }
  listPairing(
    accountId: string,
    idleSince: Date,
    filter: { active: boolean },
  ): Promise<HistorySync[]> {
    return run(async () => {
      const rows = await prisma.$queryRaw<
        PairingRow[]
      >`SELECT ${PAIRING_COLUMNS}
         FROM device_whatsapp w JOIN device d ON d.id = w.device_id
         WHERE d.account_id = ${accountId} AND w.history_progress IS NOT NULL
         ORDER BY d.created_at DESC`;
      return rows
        .map((row) => toEntity(row, idleSince))
        .filter((sync) => !filter.active || sync.isActive);
    });
  }

  stopPairing(
    accountId: string,
    deviceId: string,
    idleSince: Date,
  ): Promise<HistorySync | null> {
    return run(() =>
      prisma.$transaction(async (tx) => {
        const [before] = await tx.$queryRaw<
          PairingRow[]
        >`SELECT ${PAIRING_COLUMNS}
           FROM device_whatsapp w JOIN device d ON d.id = w.device_id
           WHERE d.account_id = ${accountId} AND w.device_id = ${deviceId}
           FOR UPDATE OF w`;
        if (!before) return null;
        if (before.sync_history) {
          // The connector stops storing what the pairing still sends.
          await tx.$executeRaw`
            UPDATE device_whatsapp SET sync_history = false, updated_at = now()
            WHERE device_id = ${deviceId}`;
        }
        if (before.history_progress === null) return null; // nothing shown
        const wasRunning = statusOf(before, idleSince) === "RUNNING";
        const after = toEntity({ ...before, sync_history: false }, idleSince);
        if (wasRunning) {
          const { id, status, done, total } = after.toJSON();
          await this.notify(tx, accountId, deviceId, {
            id,
            status,
            done,
            total,
            errorCode: null,
          });
        }
        return after;
      }),
    );
  }

  listChatsInternal(deviceId: string): Promise<HistoryChat[]> {
    return run(
      () => prisma.$queryRaw<HistoryChat[]>`
        SELECT c.id, c.jid FROM chat c
        WHERE c.device_id = ${deviceId} AND c.jid IS NOT NULL
          -- A chat the person deleted stays out of a manual sync.
          AND c.deleted_at IS NULL
          AND EXISTS (
            SELECT 1 FROM message m
            WHERE m.chat_id = c.id AND m.wa_message_id IS NOT NULL)
        ORDER BY c.id`,
    );
  }

  notifyInternal(
    accountId: string,
    deviceId: string,
    progress: HistorySyncProgressDTO,
  ): Promise<void> {
    return run(() => this.notify(prisma, accountId, deviceId, progress));
  }

  /** The notice the connector sends too (`{a, t, d, s}`). */
  private async notify(
    db: Pick<typeof prisma, "$executeRaw">,
    accountId: string,
    deviceId: string,
    progress: HistorySyncProgressDTO,
  ): Promise<void> {
    const notice = JSON.stringify({
      a: accountId,
      t: "history_sync.progress",
      d: deviceId,
      s: progress,
    });
    await db.$executeRaw`SELECT pg_notify(${LIVE_EVENTS}, ${notice})`;
  }
}
