import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Flex, Stack, Text } from "@chakra-ui/react";
import type { AccountSeatDTO, SectorMemberDTO } from "@kacto/shared-types";
import {
  FiUsers,
  FiChevronDown,
  FiCheck,
} from "@/design-system/foundations/icons";
import {
  MenuRoot,
  MenuContent,
  MenuTrigger,
  MenuItem,
} from "@/design-system/primitives/menu";
import { useOptionSearch } from "@/design-system/forms/useOptionSearch";
import { OptionSearch } from "@/design-system/forms/OptionSearch";
import { UserAvatar } from "@/design-system/media/UserAvatar";
import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { retryDeadline } from "@/core/errors/AppError";
import { useSectorPeople } from "../hooks/useSectorsPanelController";

export function SectorMemberFilter({
  seat,
  member,
  onChange,
}: {
  seat: AccountSeatDTO;
  member: SectorMemberDTO | null;
  onChange: (member: SectorMemberDTO | null) => void;
}) {
  const { t } = useTranslation("conversations");
  const [open, setOpen] = useState(false);
  const search = useOptionSearch();
  const { list, options, searching } = useSectorPeople(seat, search.term, open);
  const loading = searching || list.isPending;
  return (
    <MenuRoot
      lazyMount
      unmountOnExit
      onOpenChange={({ open }) => {
        setOpen(open);
        if (!open) search.reset();
      }}
      positioning={{ placement: "bottom-start" }}
    >
      <MenuTrigger asChild>
        <Button
          variant="outline"
          maxW="230px"
          data-cy="sector-member-filter"
          borderColor={member ? "border.brand" : undefined}
          bg={member ? "bg.brand.subtle" : undefined}
        >
          {member ? (
            <UserAvatar avatarRef={member.avatarRef} size={20} />
          ) : (
            <FiUsers />
          )}
          <Text as="span" truncate>
            {member?.name ?? t("sector.members")}
          </Text>
          <FiChevronDown />
        </Button>
      </MenuTrigger>
      <MenuContent
        w="min(310px, calc(100vw - 24px))"
        maxH="min(360px, var(--available-height))"
        overflowY="auto"
      >
        <OptionSearch
          search={search}
          empty={!!search.term && !loading && !list.isError && !options.length}
        />
        {!search.term && (
          <MenuItem value="all" onClick={() => onChange(null)}>
            {t("sector.allPeople")}
            {!member && <FiCheck />}
          </MenuItem>
        )}
        {loading ? (
          <LoadingIndicator size="sm" />
        ) : (
          options.map((person) => (
            <MenuItem
              key={person.id}
              value={person.id}
              onClick={() => onChange(person)}
            >
              <PersonCard person={person} />
              {member?.id === person.id && <FiCheck />}
            </MenuItem>
          ))
        )}
        {!searching && (list.hasNextPage || list.isError) && (
          <LoadMoreFooter
            failed={list.isError}
            retryAt={retryDeadline(list)}
            isLoading={list.isFetching}
            onLoadMore={() =>
              void (list.data
                ? list.fetchNextPage({ cancelRefetch: false })
                : list.refetch())
            }
          />
        )}
      </MenuContent>
    </MenuRoot>
  );
}
export function PersonCard({ person }: { person: SectorMemberDTO }) {
  return (
    <Flex gap="2.5" flex="1" align="center" minW={0}>
      <UserAvatar avatarRef={person.avatarRef} size={32} />
      <Stack gap="0" minW={0}>
        <Text fontSize="sm" fontWeight="medium" truncate>
          {person.name}
        </Text>
        <Text fontSize="xs" color="text.muted" truncate>
          {person.email}
        </Text>
      </Stack>
    </Flex>
  );
}
