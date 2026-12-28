import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/core/query/queryKeys";
import { useLiveEvents } from "@/shared/hooks/useLiveEvents";

export const LIVE_DEALS_BATCH_MS = 300;
export const moveScope = (id: string) => "pipeline-deal-move:" + id;

interface Changes {
  stages: Set<string>;
  all: boolean;
  groups: boolean;
}
interface ReadWindow {
  changes: Changes;
  busy: boolean;
}

const emptyChanges = (): Changes => ({
  stages: new Set(),
  all: false,
  groups: false,
});

// A move and its stream notice can arrive in either order. Keep a single
// window per client and origin, including when the board is remounted.
const batches = new WeakMap<QueryClient, Map<string, ReadWindow>>();

export function queueBoardRead(
  client: QueryClient,
  pipelineId: string,
  change: "groups" | "all" | readonly string[],
) {
  let pending = batches.get(client);
  if (!pending) {
    pending = new Map();
    batches.set(client, pending);
  }
  const state = pending.get(pipelineId) ?? {
    changes: emptyChanges(),
    busy: false,
  };
  pending.set(pipelineId, state);
  const batch = state.changes;
  if (change === "all") batch.all = true;
  else if (change === "groups") batch.groups = true;
  else for (const stageId of change) batch.stages.add(stageId);

  // Fixed window: a continuous stream cannot postpone the read forever.
  // Never cancel a slow read on the next tick. Fold notices that arrive
  // while it runs into one follow-up batch.
  if (state.busy) return;
  state.busy = true;
  const flush = async () => {
    // onSettled schedules the next flush. Keep remote edits in this batch.
    if (
      client.isMutating({
        predicate: (m) => m.options.scope?.id === moveScope(pipelineId),
      })
    ) {
      state.busy = false;
      return;
    }
    const current = state.changes;
    const next = emptyChanges();
    state.changes = next;
    try {
      await refreshBoard(client, pipelineId, current);
    } finally {
      if (next.all || next.groups || next.stages.size)
        setTimeout(flush, LIVE_DEALS_BATCH_MS);
      else pending.delete(pipelineId);
    }
  };
  setTimeout(flush, LIVE_DEALS_BATCH_MS);
}

async function refreshBoard(client: QueryClient, id: string, batch: Changes) {
  const keys = queryKeys.pipeline;
  const reads: Promise<void>[] = [];
  if (batch.all || batch.stages.size) {
    reads.push(
      client.invalidateQueries({
        queryKey: keys.deals(id),
        // Stage metadata covers every sort and filter, including inactive
        // ones. Read counts, open details and history along with the columns.
        predicate: (query) =>
          batch.all ||
          typeof query.meta?.stageId !== "string" ||
          batch.stages.has(query.meta.stageId),
      }),
    );
  }
  if (batch.groups || batch.all) {
    reads.push(client.invalidateQueries({ queryKey: keys.groups() }));
  }
  if (batch.all || batch.stages.size > 1) {
    reads.push(client.invalidateQueries({ queryKey: keys.detail(id) }));
  }
  await Promise.all(reads);
}

export function usePipelineLive(pipelineId: string) {
  const client = useQueryClient();
  useLiveEvents({
    onEvent: (event) => {
      if (event.type !== "deal.updated") return;
      queueBoardRead(
        client,
        pipelineId,
        event.pipelineId !== pipelineId
          ? "groups"
          : event.stageIds?.length
            ? event.stageIds
            : "all",
      );
    },
    onResync: () => queueBoardRead(client, pipelineId, "all"),
  });
}
