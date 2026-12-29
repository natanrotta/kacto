import { Button, Box, Group, Icon, chakra } from "@chakra-ui/react";
import {
  FiBriefcase,
  FiChevronDown,
  FiChevronRight,
} from "@/design-system/foundations/icons";
import {
  MenuRoot,
  MenuTrigger,
  MenuContent,
  MenuRadioItem,
  MenuRadioItemGroup,
  MenuItem,
} from "@/design-system/primitives/menu";
import { useContactDealsTabController } from "@/modules/contacts";
import type { ContactDealDTO } from "@kacto/shared-types";
import { formatDateTime } from "@/shared/utils/date/date";

export function ChatDealMenu({
  contactId,
  name,
  selectedId,
  onSelect,
  onOpenDetails,
}: {
  contactId: string;
  name: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenDetails: () => void;
}) {
  const { t, query } = useContactDealsTabController({ contactId, now: 0 });
  const deals = query.data?.pages.flatMap((p) => p.deals) ?? [];
  const current = deals.find((d) => d.id === selectedId) ?? deals[0];
  if (!current) return null;
  const info = (deal: ContactDealDTO, option = false) => (
    <Box as="span" minW={0} textAlign="start" flex="1">
      <chakra.span
        display="block"
        truncate
        fontSize={option ? "sm" : "xs"}
        lineHeight={option ? "short" : "14px"}
        fontWeight="medium"
      >
        {name}
      </chakra.span>
      <chakra.span
        display="flex"
        alignItems="center"
        gap={option ? "1" : "0.5"}
        color="text.muted"
        fontSize={option ? "xs" : "11px"}
        lineHeight={option ? "short" : "12px"}
      >
        <chakra.span truncate>{deal.pipelineName}</chakra.span>
        <Icon boxSize="3">
          <FiChevronRight />
        </Icon>
        <chakra.span truncate>{deal.stageName}</chakra.span>
      </chakra.span>
      {option && (
        <chakra.span display="block" color="text.muted" fontSize="2xs">
          {formatDateTime(deal.createdAt)}
        </chakra.span>
      )}
    </Box>
  );
  return (
    <MenuRoot positioning={{ placement: "bottom-end" }}>
      <Group attached minW={0} maxW={{ base: "60%", md: "240px" }}>
        <Button
          size="sm"
          variant="outline"
          minW="0"
          gap="2"
          ps="1.5"
          pe="2"
          onClick={onOpenDetails}
          data-cy="header-deal"
          aria-label={[
            t("deals.open"),
            name,
            current.pipelineName,
            current.stageName,
          ].join(" · ")}
        >
          <Box
            as="span"
            display={{ base: "none", md: "flex" }}
            p="1"
            bg="bg.brand.subtle"
            color="text.brand"
            borderRadius="full"
          >
            <Icon boxSize="3.5">
              <FiBriefcase />
            </Icon>
          </Box>
          {info(current)}
        </Button>
        <MenuTrigger asChild>
          <Button
            size="sm"
            variant="outline"
            px="0"
            minW="8"
            data-cy="header-deal-switch"
            aria-label={t("deals.switch")}
            title={t("deals.switch")}
          >
            <Icon color="text.muted" boxSize="3.5">
              <FiChevronDown />
            </Icon>
          </Button>
        </MenuTrigger>
      </Group>
      <MenuContent
        w="280px"
        maxW="90vw"
        p="1.5"
        maxH="320px"
        overflowY="auto"
        borderRadius="xl"
      >
        <MenuRadioItemGroup
          value={current.id}
          onValueChange={({ value }) => onSelect(value)}
        >
          {deals.map((d) => (
            <MenuRadioItem
              key={d.id}
              value={d.id}
              gap="2"
              p="2.5"
              borderRadius="lg"
            >
              {info(d, true)}
            </MenuRadioItem>
          ))}
        </MenuRadioItemGroup>
        {query.hasNextPage && (
          <MenuItem
            value="more"
            closeOnSelect={false}
            disabled={query.isFetching}
            onClick={() => void query.fetchNextPage()}
          >
            {t("common:searchSelect.loadMore")}
          </MenuItem>
        )}
      </MenuContent>
    </MenuRoot>
  );
}
