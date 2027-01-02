import { useLoadingPhase } from "@/design-system/motion";
import { Box, Flex, IconButton, Text } from "@chakra-ui/react";

import { EMAIL_RECIPIENT_STATUSES } from "@kacto/shared-types";
import {
  FiChevronLeft,
  FiChevronRight,
  FiCircleDot,
  FiSearch,
} from "@/design-system/foundations/icons";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { DataTable } from "@/design-system/data/DataTable";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { FilterMenu } from "@/design-system/navigation/FilterMenu";
import type {
  EmailCampaign,
  EmailRecipient,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";
import {
  isRecipientEvent,
  type EmailRecipientFilter,
} from "@/modules/email-marketing/application/queries/useEmailCampaigns";
import { RECIPIENT_TONES } from "@/modules/email-marketing/utils/campaignDisplay";

import { useEmailRecipientsTableController } from "@/modules/email-marketing/hooks/useEmailRecipientsTableController";
import { ALL } from "@/modules/email-marketing/hooks/useEmailRecipientsTableController";
import { PAGE_SIZE } from "@/modules/email-marketing/hooks/useEmailRecipientsTableController";

/** The statuses of an e-mail that did not leave; the rest are events. */
const UNSENT = EMAIL_RECIPIENT_STATUSES.filter(
  (status) => !isRecipientEvent(status),
);
const getRowId = (recipient: EmailRecipient) => recipient.id;

/** Contatos of a campaign: searched by name or e-mail (on the API), by
 *  what happened to the e-mail or by status, a page of ten at a time. */
export function EmailRecipientsTable(props: { campaign: EmailCampaign }) {
  const {
    t,
    filter,
    setFilter,
    search,
    setSearch,
    query,
    previous,
    blocked,
    rows,
    total,
    current,
    view,
    goNext,
    events,
    columns,
  } = useEmailRecipientsTableController(props);
  const phase = useLoadingPhase(query.isPending);

  // The list scrolls between the filters and the pages, which stay at the
  // bottom of the modal whatever the number of rows.
  return (
    <Flex direction="column" flex="1" minH="0">
      <Flex align="center" gap="3" px="6" py="3" wrap="wrap" flexShrink={0}>
        <Box w={{ base: "full", md: "320px" }}>
          <FilterBar
            size="sm"
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder={t("recipients.search")}
          />
        </Box>
        <Text fontSize="sm" color="text.muted">
          {phase === "ready" && t("campaigns.recipients", { count: total })}
        </Text>
        <Box ml="auto">
          <FilterMenu<EmailRecipientFilter | typeof ALL>
            label={t("recipients.statusFilter")}
            icon={FiCircleDot}
            value={filter}
            allValue={ALL}
            onChange={setFilter}
            dataCy="email-recipients-filter"
            portalled={false}
            options={[
              { value: ALL, label: t("recipients.all") },
              ...events.map((value) => ({
                value,
                tone: RECIPIENT_TONES[value],
                label: t(`recipients.events.${value}`),
              })),
              ...UNSENT.map((value) => ({
                value,
                tone: RECIPIENT_TONES[value],
                label: t(`recipients.statuses.${value}`),
              })),
            ]}
          />
        </Box>
      </Flex>
      {query.isFetchNextPageError && (
        <Text role="alert">{t("common:errors.loadError")}</Text>
      )}
      <Box flex="1" minH="0" overflowY="auto">
        {phase !== "ready" ? (
          <TableSkeleton phase={phase} columns={columns.length} />
        ) : (
          <DataTable
            columns={columns}
            rows={rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)}
            getRowId={getRowId}
            ariaLabel={t("recipients.title")}
            rowHeight="60px"
            minWidth="720px"
            empty={
              query.isError ? (
                <EmptyState
                  icon={FiSearch}
                  title={t("common:errors.somethingWentWrong")}
                  description={t("common:errors.loadError")}
                  actionLabel={t("common:actions.retry")}
                  actionDisabled={blocked || query.isFetching}
                  onAction={() => void query.refetch()}
                />
              ) : (
                <EmptyState
                  icon={FiSearch}
                  title={t("recipients.none")}
                  description={t("recipients.noneDescription")}
                  size="sm"
                />
              )
            }
          />
        )}
      </Box>
      {phase === "ready" && rows.length > 0 ? (
        <Flex
          align="center"
          justify="space-between"
          px="6"
          py="3"
          gap="3"
          flexShrink={0}
          borderTopWidth="1px"
          borderColor="border.subtle"
          data-cy="email-recipients-pages"
        >
          <Text
            fontSize="sm"
            color="text.muted"
            fontVariantNumeric="tabular-nums"
          >
            {t("recipients.range", {
              from: view.from,
              to: view.to,
              total: view.totalLabel,
            })}
          </Text>
          <Flex align="center" gap="2">
            <IconButton
              size="xs"
              variant="ghost"
              aria-label={t("recipients.previous")}
              disabled={current === 0}
              onClick={() => previous(current)}
              data-cy="email-recipients-previous"
            >
              <FiChevronLeft />
            </IconButton>
            <Text
              fontSize="sm"
              color="text.secondary"
              fontVariantNumeric="tabular-nums"
            >
              {view.pages ? `${current + 1} / ${view.pages}` : current + 1}
            </Text>
            <IconButton
              size="xs"
              variant="ghost"
              aria-label={t("recipients.next")}
              disabled={
                !view.hasNext ||
                blocked ||
                query.isFetching ||
                query.isPlaceholderData
              }
              onClick={() => void goNext()}
              data-cy="email-recipients-next"
            >
              <FiChevronRight />
            </IconButton>
          </Flex>
        </Flex>
      ) : null}
    </Flex>
  );
}
