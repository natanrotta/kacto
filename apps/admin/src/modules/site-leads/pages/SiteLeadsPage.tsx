import { Box, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  ADMIN_SEARCH_MAX_LENGTH,
  SITE_LEAD_SOURCES,
  type AdminSiteLeadDTO,
} from "@kacto/shared-types";
import {
  DataTable,
  type DataTableColumn,
} from "@/design-system/data/DataTable";
import {
  EmptyState,
  SearchEmptyState,
} from "@/design-system/feedback/EmptyState";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { FiUsers } from "@/design-system/foundations/icons";
import { PageHeader } from "@/design-system/layout/PageHeader";
import { Panel } from "@/design-system/layout/Panel";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { refreshFeedback, useLoadingPhase } from "@/design-system/motion";
import { Pagination } from "@/design-system/navigation/Pagination";
import { PAGE_GUTTER_TOP, PAGE_GUTTER_X } from "@/shared/constants/layout";
import { formatDateTime } from "@/shared/utils/format";
import { useSiteLeadsPageController } from "@/modules/site-leads/hooks/useSiteLeadsPageController";

/** Where the lead came from, as the visitor's own campaign named it. */
function campaign(lead: AdminSiteLeadDTO): string | null {
  const parts = [
    lead.utm?.["source"],
    lead.utm?.["medium"],
    lead.utm?.["campaign"],
  ];
  return parts.some(Boolean) ? parts.filter(Boolean).join(" · ") : null;
}

/** The people who filled in the form of the public site, newest first. */
export function SiteLeadsPage() {
  const { t } = useTranslation("admin", { keyPrefix: "siteLeads" });
  const { leads, page, setPage, search, changeSearch, term, stale } =
    useSiteLeadsPageController();
  const phase = useLoadingPhase(leads.isPending, "site-leads");
  // An empty page kept from another search says nothing about this one.
  const awaitingFirstRows = stale && leads.data?.items.length === 0;

  const columns: DataTableColumn<AdminSiteLeadDTO>[] = [
    {
      key: "name",
      header: t("name"),
      render: (lead) => (
        <Text fontWeight="medium" truncate title={lead.name}>
          {lead.name}
        </Text>
      ),
    },
    {
      key: "email",
      header: t("email"),
      render: (lead) => (
        <Text truncate title={lead.email}>
          {lead.email}
        </Text>
      ),
    },
    {
      key: "phone",
      header: t("phone"),
      width: "160px",
      render: (lead) => lead.phone,
    },
    {
      key: "source",
      header: t("source"),
      width: "150px",
      render: (lead) =>
        SITE_LEAD_SOURCES.includes(lead.source)
          ? t(`sources.${lead.source}`)
          : lead.source,
    },
    {
      key: "campaign",
      header: t("campaign"),
      render: (lead) => (
        <Text
          fontSize="xs"
          color="text.muted"
          truncate
          title={campaign(lead) ?? undefined}
        >
          {campaign(lead) ?? t("noCampaign")}
        </Text>
      ),
    },
    {
      key: "createdAt",
      header: t("createdAt"),
      width: "150px",
      align: "end",
      render: (lead) => (
        <Text fontSize="xs" color="text.muted">
          {formatDateTime(lead.createdAt)}
        </Text>
      ),
    },
  ];

  return (
    <Box px={PAGE_GUTTER_X} pt={PAGE_GUTTER_TOP} pb="6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        icon={FiUsers}
        count={leads.data?.meta.total}
        countLabel={t("countLabel")}
      />
      <Panel mt="4" {...refreshFeedback(leads.isPlaceholderData)}>
        <PanelToolbar
          maxLength={ADMIN_SEARCH_MAX_LENGTH}
          searchValue={search}
          onSearchChange={changeSearch}
          searchPlaceholder={t("search")}
          searchLabel={t("search")}
        />
        {phase !== "ready" || awaitingFirstRows ? (
          <TableSkeleton
            phase={phase === "ready" ? "skeleton" : phase}
            columns={6}
          />
        ) : !leads.data ? (
          <Box p="4">
            <RetryNotice
              title={t("loadError")}
              description={t("loadErrorHint")}
              retryLabel={t("retry")}
              onRetry={() => void leads.refetch()}
              disabled={leads.isFetching}
            />
          </Box>
        ) : leads.data.items.length === 0 && page === 1 ? (
          term ? (
            <SearchEmptyState
              title={t("noResults")}
              onClear={() => changeSearch("")}
            />
          ) : (
            <EmptyState
              icon={FiUsers}
              title={t("empty")}
              description={t("emptyHint")}
            />
          )
        ) : (
          <>
            <DataTable
              ariaLabel={t("table")}
              columns={columns}
              rows={leads.data.items}
              getRowId={(lead) => lead.id}
              minWidth="1040px"
            />
            {(page > 1 || leads.data.meta.totalPages > 1) && (
              <Flex
                justify="end"
                p="3"
                borderTopWidth="1px"
                borderColor="border.subtle"
              >
                <Pagination
                  previousLabel={t("prev")}
                  nextLabel={t("next")}
                  page={leads.data.meta.page}
                  totalPages={leads.data.meta.totalPages}
                  onChange={setPage}
                  disabled={leads.isFetching || stale}
                />
              </Flex>
            )}
          </>
        )}
      </Panel>
    </Box>
  );
}
