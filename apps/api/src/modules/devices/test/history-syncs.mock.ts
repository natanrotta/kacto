import { randomUUID } from "node:crypto";
import {
  HistorySync,
  type HistorySyncProps,
} from "@modules/devices/domain/entity/history-sync.entity";
import type { IHistorySyncsRepository } from "@modules/devices/domain/repository/history-syncs-repository.interface";

export function makeHistorySync(
  overrides: Partial<HistorySyncProps> = {},
): HistorySync {
  const now = new Date();
  return new HistorySync({
    id: randomUUID(),
    accountId: "account-1",
    deviceId: "device-1",
    deviceName: "Phone",
    trigger: "MANUAL",
    status: "QUEUED",
    total: 0,
    done: 0,
    errorCode: null,
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    finishedAt: null,
    ...overrides,
  });
}

export const mockHistorySyncsRepository = () => {
  const rows = new Map<string, HistorySyncProps>();
  return {
    async reserveManual(props: HistorySyncProps) {
      const prev = rows.get(props.deviceId);
      if (prev && new HistorySync(prev).isActive) return prev;
      rows.set(props.deviceId, props);
      return props;
    },
    async listManual(accountId: string) {
      return [...rows.values()].filter((r) => r.accountId === accountId);
    },
    async updateManual(
      accountId: string,
      id: string,
      _owner: string | null,
      patch: Partial<HistorySyncProps>,
    ) {
      const row = [...rows.values()].find(
        (r) => r.id === id && r.accountId === accountId,
      );
      if (!row || !new HistorySync(row).isActive) return null;
      const next = { ...row, ...patch };
      rows.set(row.deviceId, next);
      return next;
    },
    listPairing: vi
      .fn<IHistorySyncsRepository["listPairing"]>()
      .mockResolvedValue([]),
    stopPairing: vi
      .fn<IHistorySyncsRepository["stopPairing"]>()
      .mockResolvedValue(null),
    listChatsInternal: vi
      .fn<IHistorySyncsRepository["listChatsInternal"]>()
      .mockResolvedValue([]),
    notifyInternal: vi
      .fn<IHistorySyncsRepository["notifyInternal"]>()
      .mockResolvedValue(undefined),
  };
};
