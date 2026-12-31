import { HISTORY_SYNC_STATUSES } from "@kacto/shared-types";
import { isActiveHistorySync } from "./history-sync";

describe("history sync vocabulary", () => {
  it("counts only QUEUED and RUNNING as active", () => {
    expect(HISTORY_SYNC_STATUSES.filter(isActiveHistorySync)).toEqual([
      "QUEUED",
      "RUNNING",
    ]);
  });
});
