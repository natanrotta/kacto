import { randomUUID } from "node:crypto";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import {
  HistorySync,
  type HistorySyncProps,
} from "@modules/devices/domain/entity/history-sync.entity";
import type { IHistorySyncsRepository } from "@modules/devices/domain/repository/history-syncs-repository.interface";
import { isActiveHistorySync } from "@modules/devices/domain/value-object/history-sync";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";

export type HistorySyncEnd = "DONE" | "FAILED" | "CANCELED";

/** Postgres owns the lease. This map only tracks tasks to drain locally. */
@injectable()
export class HistorySyncTracker {
  private readonly owner = randomUUID();
  private readonly syncs = new Map<string, HistorySyncProps>();
  constructor(
    @inject(DI_TOKENS.HistorySyncsRepository)
    private readonly historySyncs: IHistorySyncsRepository,
    @inject(DI_TOKENS.LoggerProvider)
    private readonly logger: ILoggerProvider,
  ) {}

  /** A new QUEUED one, unless the device has an active one: then that one. */
  async start(
    device: { accountId: string; deviceId: string; deviceName: string },
    now: Date,
  ) {
    const props: HistorySyncProps = {
      id: randomUUID(),
      ...device,
      trigger: "MANUAL",
      status: "QUEUED",
      total: 0,
      done: 0,
      errorCode: null,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      finishedAt: null,
    };
    const saved = await this.historySyncs.reserveManual(props, this.owner);
    const isNew = saved.id === props.id;
    if (isNew) {
      this.syncs.set(props.id, props);
      this.announce(props);
    }
    return { sync: new HistorySync(saved), isNew };
  }
  async list(accountId: string, filter: { active: boolean }) {
    return (await this.historySyncs.listManual(accountId))
      .filter((p) => !filter.active || isActiveHistorySync(p.status))
      .map((p) => new HistorySync(p));
  }
  async cancel(accountId: string, id: string, now: Date) {
    const canceled = await this.historySyncs.updateManual(accountId, id, null, {
      status: "CANCELED",
      finishedAt: now,
      updatedAt: now,
    });
    if (canceled) {
      this.syncs.delete(id);
      this.announce(canceled);
      return new HistorySync(canceled);
    }
    return (
      (await this.list(accountId, { active: false })).find(
        (s) => s.id === id,
      ) ?? null
    );
  }
  findActive(id: string) {
    const state = this.syncs.get(id);
    return state ? new HistorySync(state) : null;
  }
  begin(id: string, now: Date) {
    return this.change(id, { status: "RUNNING", startedAt: now });
  }
  progress(id: string, progress: { done: number; total: number }) {
    return this.change(id, progress);
  }
  finish(
    id: string,
    status: HistorySyncEnd,
    errorCode: string | null,
    now: Date,
  ) {
    return this.change(id, { status, errorCode, finishedAt: now });
  }
  async stopAll(errorCode: string, now: Date) {
    await Promise.all(
      [...this.syncs.keys()].map((id) =>
        this.finish(id, "FAILED", errorCode, now),
      ),
    );
  }
  private async change(id: string, patch: Partial<HistorySyncProps>) {
    const prev = this.syncs.get(id);
    if (!prev) return false;
    const next = await this.historySyncs.updateManual(
      prev.accountId,
      id,
      this.owner,
      { ...patch, updatedAt: new Date() },
    );
    if (!next || !isActiveHistorySync(next.status)) this.syncs.delete(id);
    else this.syncs.set(id, next);
    if (
      next &&
      (next.status !== prev.status ||
        next.total !== prev.total ||
        next.done !== prev.done)
    )
      this.announce(next);
    return !!next;
  }
  /** Never fails the import: the dashboard reads the list again later. */
  private announce(props: HistorySyncProps): void {
    const { id, status, done, total, errorCode } = props;
    void this.historySyncs
      .notifyInternal(props.accountId, props.deviceId, {
        id,
        status,
        done,
        total,
        errorCode,
      })
      .catch((error: unknown) => {
        this.logger.warn(
          {
            deviceId: props.deviceId,
            error: error instanceof Error ? error.name : "unknown",
          },
          "the progress of a history sync was not told",
        );
      });
  }
}
