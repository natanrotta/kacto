import { memo } from "react";
import { ContactRecordCard, ContactRecordList } from "./ContactRecordCards";
import { Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { ContactDealDTO, DealStatus } from "@kacto/shared-types";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { StatusBadge, type StatusTone } from "@/design-system/data/StatusBadge";
import { formatCents } from "@/shared/utils/currency/money";
import { FiLayers, FiBriefcase } from "@/design-system/foundations/icons";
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
  const deals = query.data?.pages.flatMap((page) => page.deals) ?? [];
  return (
    <ContactRecordList
      name="contact-deals"
      query={query}
      error={{
        title: t("deals.error.title"),
        description: t("deals.error.description"),
        retryLabel: t("deals.error.retry"),
      }}
      empty={
        <EmptyState
          size="sm"
          icon={FiBriefcase}
          title={t("deals.empty.title")}
          description={t("deals.empty.description")}
        />
      }
    >
      {deals.map((deal) => (
        <ContactDealRow key={deal.id} deal={deal} now={now} />
      ))}
    </ContactRecordList>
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
    <ContactRecordCard
      name="contact-deal"
      to={contactDealPath(deal)}
      icon={<FiLayers />}
      color={deal.stageColor}
      context={place}
      title={deal.stageName}
      detail={details.join(" · ")}
    >
      <StatusBadge
        status={STATUS_TONE[deal.status]}
        label={t(`deals.status.${deal.status}`)}
      />
      {deal.valueCents !== null && (
        <Text textStyle="numeric" fontSize="sm" fontWeight="medium">
          {formatCents(deal.valueCents)}
        </Text>
      )}
    </ContactRecordCard>
  );
});
