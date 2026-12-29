import { Flex, Stack } from "@chakra-ui/react";

import { ActivityKindFilter, ActivityTimeline } from "@/modules/activity";

import { useContactHistoryTabController } from "@/modules/contacts/hooks/useContactHistoryTabController";

/** What happened to a contact, its deals and its chats, by kind. Read when
 *  the tab opens. */
export function ContactHistoryTab(props: { contactId: string }) {
  const { t, kind, setKind, query } = useContactHistoryTabController(props);

  return (
    <Stack gap="4">
      <Flex justify="flex-end">
        <ActivityKindFilter kind={kind} onChange={setKind} />
      </Flex>
      <ActivityTimeline
        query={query}
        emptyDescription={t(kind ? "activity:empty.filtered" : "historyEmpty")}
        showsDeals
      />
    </Stack>
  );
}
