import type { AccountHistoryDTO } from "@kacto/shared-types";
import { normalizeSearch } from "@/shared/utils/string/normalizeSearch";
import { activityActor, activityText } from "./activityText";

/** Only search text visible to the reader, including localized event descriptions. */
export function searchActivity(
  history: AccountHistoryDTO | undefined,
  search: string,
  t: Parameters<typeof activityText>[1],
) {
  const term = normalizeSearch(search);
  if (!history || !term) return history;
  const events = history.events.filter((event) => {
    const note =
      event.type === "deal.note_added"
        ? history.notes?.[event.payload.noteId]
        : null;
    return [activityText(event, t), activityActor(event, t), note].some(
      (text) => text && normalizeSearch(text).includes(term),
    );
  });
  return { ...history, events };
}
