import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import { retryDeadline } from "@/core/errors/AppError";
import { memo } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Flex, Icon, Skeleton, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { ContactDealDTO, DealStatus } from "@kacto/shared-types";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { StatusBadge, type StatusTone } from "@/design-system/data/StatusBadge";
import { tagTint, tagColorToken } from "../utils/tagColors";
import { formatCents } from "@/shared/utils/currency/money";
import {
  FiLayers,
  FiClock,
  FiBriefcase,
  FiChevronRight,
} from "@/design-system/foundations/icons";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { useContactDealsTabController } from "@/modules/contacts/hooks/useContactDealsTabController";
import type { ContactDealsTabProps } from "@/modules/contacts/hooks/useContactDealsTabController";

const DAY_MS = 24 * 60 * 60 * 1000;

const STATUS_TONE: Record<DealStatus, StatusTone> = {
  OPEN: "info",
  WON: "success",
  LOST: "error",
};

/** The board of the deal's origin with the deal open (`DealsBoard` reads
 *  `?deal=`). */
function contactDealPath(
  deal: Pick<ContactDealDTO, "id" | "pipelineId">,
): string {
  const board = ROUTE_PATHS.pipeline.replace(
    "/:pipelineId?",
    `/${encodeURIComponent(deal.pipelineId)}`,
  );
  return `${board}?${new URLSearchParams({ deal: deal.id })}`;
}

/**
 * The contact's deals in every origin: its stage, where it is (group ›
 * origin), how long in the stage, who has it, and its status. A line opens
 * the deal on its board.
 */
export function ContactDealsTab(props: ContactDealsTabProps) {
  const { now, t, query } = useContactDealsTabController(props);
  const phase = useLoadingPhase(query.isPending);

  if (phase !== "ready") {
    return (
      <DelayedSkeleton phase={phase}>
        <Stack gap="2" data-cy="contact-deals-loading">
          <Skeleton h="14" borderRadius="lg" />
          <Skeleton h="14" borderRadius="lg" />
        </Stack>
      </DelayedSkeleton>
    );
  }
  if (!query.data) {
    return (
      <EmptyState
        size="sm"
        icon={FiBriefcase}
        title={t("deals.error.title")}
        description={t("deals.error.description")}
        actionLabel={t("deals.error.retry")}
        onAction={() => void query.refetch()}
      />
    );
  }
  const deals = query.data.pages.flatMap((page) => page.deals);
  if (deals.length === 0) {
    return (
      <EmptyState
        size="sm"
        icon={FiBriefcase}
        title={t("deals.empty.title")}
        description={t("deals.empty.description")}
      />
    );
  }
  return (
    <Stack as="ul" gap="2" listStyleType="none" data-cy="contact-deals">
      {deals.map((deal) => (
        <ContactDealRow key={deal.id} deal={deal} now={now} />
      ))}
      {query.hasNextPage && (
        <Box as="li">
          <LoadMoreFooter
            failed={query.isFetchNextPageError}
            retryAt={retryDeadline(query)}
            isLoading={query.isFetching}
            onLoadMore={() =>
              void query.fetchNextPage({ cancelRefetch: false })
            }
          />
        </Box>
      )}
    </Stack>
  );
}

const ContactDealRow = memo(function ContactDealRow({
  deal,
  now,
}: {
  deal: ContactDealDTO;
  now: number;
}) {
  const { t } = useTranslation("contacts");
  const days = Math.max(
    0,
    Math.floor((now - new Date(deal.stageEnteredAt).getTime()) / DAY_MS),
  );
  const place = [deal.groupName, deal.pipelineName].filter(Boolean).join(" › ");
  const details = [
    t("deals.inStage", { count: days }),
    deal.assignee?.name,
  ].filter(Boolean);

  return (
    <Box as="li">
      <Flex
        asChild
        align="center"
        gap={{ base: "2", sm: "3" }}
        px="3"
        py="3"
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="lg"
        color="inherit"
        textDecoration="none"
        transition="background-color 150ms"
        _hover={{
          bg: "bg.hover",
          borderColor: "border.brand",
          textDecoration: "none",
        }}
        _focusVisible={{
          outline: "2px solid",
          outlineColor: "border.brand",
          outlineOffset: "-2px",
        }}
        data-cy="contact-deal"
      >
        <RouterLink to={contactDealPath(deal)}>
          <Flex
            flexShrink={0}
            align="center"
            justify="center"
            boxSize={{ base: "8", sm: "10" }}
            borderRadius="lg"
            bg={tagTint(deal.stageColor)}
            color={tagColorToken(deal.stageColor)}
          >
            <Icon boxSize="5" aria-hidden>
              <FiLayers />
            </Icon>
          </Flex>
          <Stack gap="0.5" flex="1" minW={0}>
            <Text
              textStyle="caption"
              color="text.secondary"
              lineClamp={{ base: 2, sm: 1 }}
              overflowWrap="anywhere"
              title={place}
            >
              {place}
            </Text>
            <Text
              textStyle="body"
              fontWeight="semibold"
              truncate
              title={deal.stageName}
            >
              {deal.stageName}
            </Text>
            <Flex align="center" gap="1" color="text.muted" textStyle="caption">
              <Icon boxSize="3" flexShrink={0} aria-hidden>
                <FiClock />
              </Icon>
              <Text
                lineClamp={{ base: 3, sm: 1 }}
                overflowWrap="anywhere"
                title={details.join(" · ")}
              >
                {details.join(" · ")}
              </Text>
            </Flex>
          </Stack>
          <Stack align="end" gap="1" maxW="40%">
            <StatusBadge
              status={STATUS_TONE[deal.status]}
              label={t(`deals.status.${deal.status}`)}
            />
            {deal.valueCents !== null && (
              <Text textStyle="numeric" fontSize="sm" fontWeight="medium">
                {formatCents(deal.valueCents)}
              </Text>
            )}
          </Stack>
          <Icon
            boxSize="4"
            color="text.muted"
            display={{ base: "none", sm: "block" }}
            aria-hidden
          >
            <FiChevronRight />
          </Icon>
        </RouterLink>
      </Flex>
    </Box>
  );
});
