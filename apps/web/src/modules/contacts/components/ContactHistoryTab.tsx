import { Button, Collapsible, Flex, Stack } from "@chakra-ui/react";
import { FiChevronDown } from "@/design-system/foundations/icons";
import { ContactIdentitiesTab } from "@/modules/contacts/components/ContactIdentitiesTab";

import { ActivityKindFilter, ActivityTimeline } from "@/modules/activity";

import { useContactHistoryTabController } from "@/modules/contacts/hooks/useContactHistoryTabController";

/** What happened to a contact, its deals and its chats, by kind. Read when
 *  the tab opens. */
export function ContactHistoryTab(props: {
  contactId: string;
  showChannels?: boolean;
}) {
  const { t, kind, setKind, query } = useContactHistoryTabController(props);

  return (
    <Stack gap="4">
      <Collapsible.Root lazyMount unmountOnExit>
        <Flex
          justify={props.showChannels ? "space-between" : "flex-end"}
          align="center"
          gap="2"
          wrap="wrap"
        >
          {props.showChannels && (
            <Collapsible.Trigger asChild>
              <Button type="button" variant="ghost" size="sm">
                {t("identities.channels")}
                <Collapsible.Indicator _open={{ transform: "rotate(180deg)" }}>
                  <FiChevronDown />
                </Collapsible.Indicator>
              </Button>
            </Collapsible.Trigger>
          )}
          <ActivityKindFilter kind={kind} onChange={setKind} />
        </Flex>
        {props.showChannels && (
          <Collapsible.Content pt="3">
            <ContactIdentitiesTab contactId={props.contactId} />
          </Collapsible.Content>
        )}
      </Collapsible.Root>
      <ActivityTimeline
        query={query}
        emptyDescription={t(kind ? "activity:empty.filtered" : "historyEmpty")}
        showsDeals
      />
    </Stack>
  );
}
