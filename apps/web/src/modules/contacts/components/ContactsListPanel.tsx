import { refreshFeedback, useLoadingPhase } from "@/design-system/motion";
import { ActiveFieldFilters, FieldFilterButton } from "@/modules/custom-fields";
import { retryDeadline } from "@/core/errors/AppError";
import { Box, Flex } from "@chakra-ui/react";
import type { ContactEmailFilter } from "@/modules/contacts/domain/entities/Contact";

import { ContactsTable } from "@/modules/contacts/components/contact-table/ContactsTable";
import { CampaignsFilterMenu } from "@/modules/contacts/components/filters/CampaignsFilterMenu";

import { TagsFilterMenu } from "@/modules/contacts/components/filters/TagsFilterMenu";
import { FiAtSign, FiSearch, FiUsers } from "@/design-system/foundations/icons";

import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";

import { CountBadge } from "@/design-system/data/CountBadge";
import { DayRangeFilterMenu } from "@/design-system/navigation/DayRangeFilterMenu";
import { EmptyState } from "@/design-system/feedback/EmptyState";

import { FilterMenu } from "@/design-system/navigation/FilterMenu";

import { Panel } from "@/design-system/layout/Panel";

import type { ContactsView } from "../hooks/useContactsPageController";
export function ContactsListPanel({
  t,
  canTag,
  canReadCampaigns,
  filters,
  listQuery,
  hasNextPage,
  contacts,
  total,
  selectedIds,
  openNew,
  openContact,
  askDelete,
  toggle,
  toggleAll,
  loadMore,
  emailOptions,
}: Pick<
  ContactsView,
  | "t"
  | "canTag"
  | "canReadCampaigns"
  | "filters"
  | "listQuery"
  | "hasNextPage"
  | "contacts"
  | "total"
  | "selectedIds"
  | "openNew"
  | "openContact"
  | "askDelete"
  | "toggle"
  | "toggleAll"
  | "loadMore"
  | "emailOptions"
>) {
  const phase = useLoadingPhase(
    !listQuery.data && !listQuery.isError,
    "primary",
  );
  const renderBody = () => {
    if (phase !== "ready") return <TableSkeleton phase={phase} columns={6} />;
    if (listQuery.isError && !listQuery.data) {
      return (
        <EmptyState
          icon={FiUsers}
          title={t("error.title")}
          description={t("error.description")}
          actionLabel={t("error.retry")}
          onAction={() => void listQuery.refetch()}
          size="sm"
        />
      );
    }
    if (contacts.length === 0 && !filters.isFiltered) {
      return (
        <EmptyState
          icon={FiUsers}
          title={t("empty.title")}
          description={t("empty.description")}
          actionLabel={t("newContact")}
          onAction={openNew}
          size="sm"
        />
      );
    }
    return (
      <Box
        display="flex"
        flexDirection="column"
        flex="1"
        minH={0}
        {...refreshFeedback(listQuery.isPlaceholderData)}
      >
        <ContactsTable
          contacts={contacts}
          selectedIds={selectedIds}
          onToggle={toggle}
          onToggleAll={toggleAll}
          onOpen={openContact}
          onDelete={askDelete}
          hasMore={Boolean(hasNextPage)}
          loadFailed={listQuery.isFetchNextPageError}
          retryAt={retryDeadline(listQuery)}
          isLoadingMore={listQuery.isFetching || listQuery.isPlaceholderData}
          onLoadMore={loadMore}
          empty={
            contacts.length === 0 && (
              <EmptyState
                icon={FiSearch}
                title={t("noResults.title")}
                description={t("noResults.description")}
                actionLabel={t("noResults.clear")}
                onAction={filters.clear}
                size="sm"
              />
            )
          }
        />
      </Box>
    );
  };

  return (
    <>
      <Panel
        wrapActions
        title={
          <Flex as="span" align="center" gap="2">
            {t(filters.isFiltered ? "list.filtered" : "list.all")}
            {phase === "ready" && (
              <CountBadge
                count={total}
                max={Number.MAX_SAFE_INTEGER}
                variant="subtle"
                ariaLabel={t("list.count", { count: total })}
              />
            )}
          </Flex>
        }
        actions={
          <>
            {canTag && (
              <TagsFilterMenu
                tagIds={filters.tagIds}
                tagMatch={filters.tagMatch}
                onToggle={filters.toggleTag}
                onMatchChange={filters.setTagMatch}
                onClear={filters.clearTags}
              />
            )}
            <FilterMenu<ContactEmailFilter>
              label={t("filter.email")}
              icon={FiAtSign}
              value={filters.email}
              allValue="any"
              options={emailOptions}
              onChange={filters.setEmail}
              dataCy="contacts-email-filter"
            />
            {canReadCampaigns && (
              <CampaignsFilterMenu
                value={filters.campaigns}
                onChange={filters.setCampaigns}
              />
            )}
            <DayRangeFilterMenu
              label={t("filter.created")}
              from={filters.days.from}
              to={filters.days.to}
              onChange={filters.setDays}
              onClear={filters.clearDays}
              dataCy="contacts-created-filter"
            />
            <FieldFilterButton
              kind="contact"
              value={filters.fields}
              onChange={filters.setFields}
            />
          </>
        }
        // Fills what the header leaves of the page; the table scrolls inside.
        flexGrow={1}
        flexBasis="0px"
        minH="360px"
      >
        {filters.fields && (
          <Box
            px="4"
            py="2.5"
            bg="bg.subtle"
            borderBottomWidth="1px"
            borderColor="border.subtle"
          >
            <ActiveFieldFilters
              kind="contact"
              value={filters.fields}
              onChange={filters.setFields}
            />
          </Box>
        )}
        {renderBody()}
      </Panel>
    </>
  );
}
