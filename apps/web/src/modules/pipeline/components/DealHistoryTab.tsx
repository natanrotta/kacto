import { Stack } from "@chakra-ui/react";

import { ActivityTimeline } from "@/modules/activity";

import { useDealHistoryTabController } from "@/modules/pipeline/hooks/useDealHistoryTabController";
import type { DealHistoryTabProps } from "@/modules/pipeline/hooks/useDealHistoryTabController";

/** What happened to a deal, the newest first, and where to write a note in it.
 *  Read when the tab opens. */
export function DealHistoryTab(props: DealHistoryTabProps) {
  const { noteField, t, query } = useDealHistoryTabController(props);

  return (
    <Stack gap="6">
      {noteField}
      <ActivityTimeline
        query={query}
        emptyDescription={t("deals.history.emptyDescription")}
      />
    </Stack>
  );
}
