import { useTranslation } from "react-i18next";
import {
  useBackgroundWork,
  preparedPercent,
} from "@/shared/hooks/useBackgroundWork";
import { useBulkProgressQuery } from "@/modules/bulk-operations/application/queries/useBulkProgress";
import { useCancelBulk } from "@/modules/bulk-operations/application/mutations/useCancelBulk";
export function useBulkProgressController() {
  const { t } = useTranslation("contacts");
  const pending = useBulkProgressQuery();
  const cancel = useCancelBulk();
  const items = pending.map((op) => {
    const title = t("queue." + op.action) + " · " + t("queue." + op.kind);
    const prepared = op.prepared ?? op.processed;
    const saving = op.total > 0 && prepared >= op.total;
    const waiting = op.status === "queued" || op.status === "retrying";
    const percentage = waiting ? null : preparedPercent(prepared, op.total);
    const stage = waiting
      ? t(op.status === "queued" ? "queue.queued" : "queue.retrying", {
          attempt: op.attempts,
        })
      : saving
        ? t("queue.saving")
        : t("queue.running");
    const detail =
      percentage === null
        ? stage
        : t("queue.preparing", { percent: percentage });
    return {
      id: op.id,
      title,
      prepared,
      total: op.total,
      stage,
      detail,
      percentage,
      canCancel: waiting || !saving,
    };
  });
  const first = items[0];
  useBackgroundWork(
    first ? first.title + " · " + first.detail : "",
    items.length,
    items.length,
  );
  return { items, cancel, t };
}
