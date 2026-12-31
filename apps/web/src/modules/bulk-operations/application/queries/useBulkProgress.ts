import { operations } from "../../infrastructure/repository";
import { useCallback, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { queryKeys } from "@/core/query/queryKeys";
import { useLiveEvents } from "@/shared/hooks/useLiveEvents";
import { useNotify } from "@/shared/hooks/useNotify";

const key = queryKeys.bulkOperations;

export function useBulkProgressQuery() {
  const client = useQueryClient();
  const { t } = useTranslation("contacts");
  const { showWarning, showSuccess } = useNotify();
  const shown = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sync = useCallback(() => {
    // Coalesce bursts from fast writes without starving long-running imports.
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      void client.invalidateQueries(
        { queryKey: key },
        { cancelRefetch: false },
      );
    }, 350);
  }, [client]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useLiveEvents({
    onEvent: (event) => {
      if (event.type === "bulk.progress") sync();
    },
    onResync: sync,
  });
  const { data } = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => operations.list(signal),
    refetchInterval: (q) => (q.state.data?.length ? 5000 : false),
    refetchOnWindowFocus: "always",
  });
  useEffect(() => {
    if (!data?.length) return;
    const notify = () => {
      if (document.visibilityState === "hidden") return;
      const finished = data.filter(
        (op) => op.finishedAt && !shown.current.has(op.id),
      );
      if (!finished.length) return;
      for (const op of finished) {
        shown.current.add(op.id);
        const message = t("queue." + op.action) + " · " + t("queue." + op.kind);
        if (op.status === "cancelled")
          showWarning(message + " — " + t("queue.cancelled"));
        else if (op.status === "failed" || op.deadAt)
          showWarning(message + " — " + t("queue.failed"));
        else if (op.failed)
          showWarning(
            message +
              " — " +
              t("queue.partial", { failed: op.failed, total: op.total }),
          );
        else
          showSuccess(
            message + " — " + "100% · " + t("queue.done", { total: op.total }),
          );
        void operations
          .acknowledge(op.id)
          .then(() => sync())
          .catch(() => {
            shown.current.delete(op.id);
          });
      }
      for (const queryKey of [
        queryKeys.contacts.all,
        queryKeys.tags.all,
        queryKeys.pipeline.all,
        queryKeys.customFields.all,
        queryKeys.conversations.allChats(),
      ]) {
        void client.invalidateQueries({ queryKey });
      }
    };
    notify();
    document.addEventListener("visibilitychange", notify);
    return () => document.removeEventListener("visibilitychange", notify);
  }, [data, client, t, showSuccess, showWarning, sync]);
  return data?.filter((op) => !op.finishedAt) ?? [];
}
