import { PAGE_SIZE } from "@kacto/shared-types";
import {
  cursorScope,
  scopedCursor,
  encodeCursor,
  decodeCursor,
} from "@shared/util/page-cursor";
import type { PageQuery } from "@shared/util/created-page";
import type { AiActionDetailDTO } from "@kacto/shared-types";
import type { IAiActionsRepository } from "@modules/ai-actions/domain/repository/ai-actions-repository.interface";
import { aiActionNotFound } from "./ai-action-errors";

/** The action as it is now: the answer to who has just changed it. */
export async function readActionDetail(
  actions: Pick<IAiActionsRepository, "findById" | "findEvents">,
  accountId: string,
  actionId: string,
): Promise<AiActionDetailDTO> {
  const [action, page] = await Promise.all([
    actions.findById(accountId, actionId),
    actionEvents(actions, accountId, actionId),
  ]);
  if (!action) throw aiActionNotFound();
  return { ...action.toDetailJSON(page.events), ...page.continuation };
}

export async function actionEvents(
  actions: Pick<IAiActionsRepository, "findEvents">,
  accountId: string,
  actionId: string,
  { limit = PAGE_SIZE, cursor }: PageQuery = {},
) {
  const scope = scopedCursor(cursorScope("action-events", accountId, actionId));
  const rows = await actions.findEvents(accountId, actionId, {
    take: limit + 1,
    ...(cursor && { after: decodeCursor(scope.decode(cursor)) }),
  });
  const events = rows.slice(0, limit);
  const last = events.at(-1);
  const nextCursor =
    last && rows.length > limit
      ? scope.encode(encodeCursor({ at: last.createdAt, id: last.id }))
      : null;
  return {
    events,
    meta: { mode: "cursor" as const, limit, nextCursor },
    continuation: nextCursor ? { eventsNextCursor: nextCursor } : {},
  };
}
