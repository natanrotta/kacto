import { MAX_AGENTS_PER_ACCOUNT } from "@pingo/shared-types";
import type {
  AgentWindow,
  IAgentsRepository,
} from "../../domain/repository/agents-repository.interface";
import { createdPage, type PageQuery } from "@shared/util/created-page";

/** Older accounts can exceed today's creation quota. One extra row avoids a
 * second query at the exact quota. Seek by value even if the anchor is gone. */
export async function* agentBatches<T extends { id: string; createdAt: Date }>(
  read: (window: AgentWindow) => Promise<T[]>,
) {
  let after: AgentWindow["after"];
  for (;;) {
    const page = await read({ take: MAX_AGENTS_PER_ACCOUNT + 1, after });
    const batch = page.slice(0, MAX_AGENTS_PER_ACCOUNT);
    if (batch.length) yield batch;
    if (page.length <= MAX_AGENTS_PER_ACCOUNT) return;
    const last = batch.at(-1)!;
    if (after && last.createdAt <= after.at && last.id === after.id)
      throw Error("Agent catalog did not advance");
    after = { at: last.createdAt, id: last.id };
  }
}

export async function agentPage(
  repo: IAgentsRepository,
  accountId: string,
  query: PageQuery,
) {
  const page = createdPage("agents", accountId, query);
  const rows = await repo.list(accountId, {
    take: page.window.take,
    after: page.window.before,
  });
  const items = rows.slice(0, page.limit);
  const { meta } = page.result(
    items.map((a) => ({ id: a.id, createdAt: a.createdAt.toISOString() })),
    rows.length > page.limit,
  );
  return { items, meta };
}
