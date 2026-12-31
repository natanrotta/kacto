import {
  useMutation,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import type { TrashEntity, TrashRestoreDTO } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import { trash } from "../../infrastructure/repositories/trash";

interface RestoreSelection {
  requests: TrashRestoreDTO[];
  signal: AbortSignal;
  onProgress: (completed: number) => void;
}

// Each target is a separate transaction. Only its own dependents may travel with it.
async function restoreSelection({
  requests,
  signal,
  onProgress,
}: RestoreSelection) {
  const remaining = [];
  for (const [index, request] of requests.entries()) {
    signal.throwIfAborted();
    try {
      await trash.restore(request, signal);
    } catch (error) {
      if (requests.length === 1 || signal.aborted) throw error;
      // Skip stale rows, but stop issuing requests on a session, network or rate limit error.
      if (!(
        error instanceof AppError && [404, 409].includes(error.statusCode)
      )) {
        return [...remaining, ...requests.slice(index)];
      }
      remaining.push(request);
    }
    onProgress(index + 1);
  }
  return remaining;
}

function affectedLists(entity: TrashEntity): QueryKey[] {
  const { contacts, conversations, pipeline, tags, customFields } = queryKeys;
  switch (entity) {
    case "contact":
      return [contacts.lists(), tags.list(), conversations.allChats()];
    case "deal":
    case "pipeline":
    case "pipeline_group":
    case "pipeline_stage":
      return [pipeline.all];
    case "chat":
      return [conversations.allChats(), conversations.summary()];
    case "chat_note":
    case "local_message":
      return [conversations.allChats(), conversations.messageLists()];
    case "scheduled_message":
      return [conversations.accountScheduled(), conversations.schedules()];
    case "sector":
      return [conversations.sectors()];
    case "quick_text":
      return [conversations.quickTexts()];
    case "device":
      return [queryKeys.devices.list()];
    case "account_webhook":
      return [queryKeys.accountWebhooks.list()];
    case "tag":
      return [tags.all, contacts.lists()];
    case "field":
    case "template":
      return [customFields.all];
    case "campaign":
      return [queryKeys.emailMarketing.campaigns(), contacts.campaignOptions()];
    case "email_template":
      return [queryKeys.emailMarketing.templates()];
    case "agent":
      return [queryKeys.aiActions.agents(), conversations.assignees()];
    case "knowledge":
      return [queryKeys.knowledge.all];
    case "member":
      return [];
  }
}

export function useRestoreTrash(scope: string, entity: TrashEntity) {
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: restoreSelection,
    // A confirmation must fail immediately offline instead of queuing a later write.
    networkMode: "always",
    retry: false,
    onError: (error, { signal }) => {
      if (!signal.aborted) handleError(error);
    },
    onSettled: async (_, __, { requests }) => {
      const kinds = new Set([
        entity,
        ...requests.flatMap(({ dependents }) =>
          dependents.map((item) => item.entity),
        ),
      ]);
      const keys = [
        queryKeys.trash.list(scope, entity),
        ...Array.from(kinds).flatMap(affectedLists),
      ];
      await Promise.all(
        keys.map((queryKey) => client.invalidateQueries({ queryKey })),
      );
    },
  });
}
