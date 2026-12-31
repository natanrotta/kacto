import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { INBOX_ASSIGNEE_TYPES } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";
import { AssigneeAvatar } from "@/entities/assignees/AssigneeAvatar";
import { LoadMoreButton } from "@/design-system/feedback/LoadMoreButton";
import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";
import { assigneeKey } from "@/modules/conversations/hooks/useInboxFilters";
import type { InboxFilterMenuProps } from "@/modules/conversations/hooks/useInboxFilterMenuController";
import { Choice } from "./InboxFilterChoice";

interface Props {
  owners: InboxFilterMenuProps["owners"];
  setAssignee: InboxFilterMenuProps["filters"]["setAssignee"];
  back: () => void;
  matches: (name: string) => boolean;
}

export function InboxAssigneeFilterOptions({
  owners,
  setAssignee,
  back,
  matches,
}: Props) {
  const { t } = useTranslation("conversations");
  const { t: tc } = useTranslation("common");
  return (
    <>
      <Choice
        selected={!owners.key}
        onClick={() => {
          setAssignee();
          back();
        }}
      >
        {t("filters.allOwners")}
      </Choice>
      <Choice
        selected={owners.key === "none"}
        icon={<AssigneeAvatar assignee={null} size={20} />}
        onClick={() => {
          setAssignee("none");
          back();
        }}
      >
        {tc("assignee.nobody")}
      </Choice>
      <Box px="2" my="3">
        <Text fontSize="xs" color="text.muted" mb="1.5">
          {t("filters.ownerType.label")}
        </Text>
        <Flex gap="1.5" role="group" aria-label={t("filters.ownerType.label")}>
          {INBOX_ASSIGNEE_TYPES.map((type) => {
            const selected = type === owners.key;
            return (
              <Button
                key={type}
                size="sm"
                variant="outline"
                flex="1"
                minW={0}
                px="1"
                aria-pressed={selected}
                borderColor={selected ? "border.brand" : undefined}
                bg={selected ? "bg.brand.subtle" : undefined}
                color={selected ? "text.brand" : undefined}
                onClick={() => setAssignee(selected ? undefined : type)}
              >
                {t(`filters.ownerType.${type}`)}
              </Button>
            );
          })}
        </Flex>
      </Box>
      {owners.options.length > 0 && (
        <Text fontSize="xs" color="text.muted" px="2" mb="1">
          {t("filters.ownerType.byName")}
        </Text>
      )}
      {owners.options
        .filter((owner) => matches(owner.name))
        .map(({ value, avatar, name }) => (
          <Choice
            key={assigneeKey(value)}
            selected={assigneeKey(value) === owners.key}
            icon={<AssigneeAvatar assignee={avatar} size={20} />}
            onClick={() => {
              setAssignee(value);
              back();
            }}
          >
            {name}
          </Choice>
        ))}
      {owners.isLoading && <LoadingIndicator size="sm" muted />}
      {(owners.hasNextPage || owners.isError) && (
        <LoadMoreButton
          variant="ghost"
          failed={owners.isError}
          loading={owners.isFetchingNextPage}
          disabled={owners.isFetching}
          onLoadMore={owners.loadMore}
        />
      )}
    </>
  );
}
