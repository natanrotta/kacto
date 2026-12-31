import { useLoadingPhase, refreshFeedback } from "@/design-system/motion";
import { PICKER_SEARCH_MAX_LENGTH } from "@kacto/shared-types";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { useMemo } from "react";
import { Box, Flex, Icon, Text } from "@chakra-ui/react";

import {
  FiFileText,
  FiMail,
  FiSearch,
} from "@/design-system/foundations/icons";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { CountBadge } from "@/design-system/data/CountBadge";
import {
  DataTable,
  type DataTableColumn,
} from "@/design-system/data/DataTable";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { Panel } from "@/design-system/layout/Panel";
import type { EmailTemplateSummaryDTO as EmailTemplate } from "@kacto/shared-types";

import { shortDayTime } from "@/modules/email-marketing/utils/campaignDisplay";
import { useEmailTemplatesPanelController } from "@/modules/email-marketing/hooks/useEmailTemplatesPanelController";
import type { EmailTemplatesPanelProps } from "@/modules/email-marketing/hooks/useEmailTemplatesPanelController";

const getRowId = (template: EmailTemplate) => template.id;

/** Templates: the account's e-mail templates, the last edited first, found by
 *  name or subject. A row opens the editor. */
export function EmailTemplatesPanel(props: EmailTemplatesPanelProps) {
  const {
    onOpen,
    onNew,
    t,
    search,
    setSearch,
    listQuery,
    retryBlocked,
    templates,
    isPending,
    isError,
    refetch,
  } = useEmailTemplatesPanelController(props);
  const phase = useLoadingPhase(isPending, "primary");

  const columns = useMemo<DataTableColumn<EmailTemplate>[]>(
    () => [
      {
        key: "template",
        header: t("templates.table.template"),
        width: "minmax(260px, 3fr)",
        render: (template) => (
          <Flex align="center" gap="3" minW={0}>
            <Flex
              align="center"
              justify="center"
              boxSize="9"
              flexShrink={0}
              borderRadius="md"
              bg="bg.sunken"
              borderWidth="1px"
              borderColor="border.subtle"
              color="text.secondary"
            >
              <Icon boxSize="4" aria-hidden>
                <FiFileText />
              </Icon>
            </Flex>
            <Flex direction="column" minW={0} lineHeight="1.35">
              <Text
                fontSize="sm"
                fontWeight="500"
                color="text.primary"
                truncate
              >
                {template.name}
              </Text>
              <Text fontSize="xs" color="text.muted" truncate>
                {template.subject}
              </Text>
            </Flex>
          </Flex>
        ),
      },
      {
        key: "format",
        header: t("templates.table.format"),
        width: "100px",
        render: (template) => (
          <Text
            fontSize="sm"
            color="text.secondary"
            data-cy="email-template-format"
          >
            {t(`editor.formats.${template.format}`)}
          </Text>
        ),
      },
      {
        key: "campaigns",
        header: t("templates.table.campaigns"),
        width: "140px",
        render: (template) => (
          <Box
            as="span"
            display="inline-flex"
            alignItems="center"
            h="5"
            px="2"
            borderRadius="full"
            bg="bg.sunken"
            fontSize="xs"
            color="text.secondary"
            fontVariantNumeric="tabular-nums"
            data-cy="email-template-campaigns"
          >
            {t("templates.campaignCount", { count: template.campaignCount })}
          </Box>
        ),
      },
      {
        key: "updatedAt",
        header: t("templates.table.updatedAt"),
        width: "140px",
        align: "end",
        render: (template) => (
          <Text
            fontSize="sm"
            color="text.secondary"
            fontVariantNumeric="tabular-nums"
          >
            {shortDayTime(template.updatedAt)}
          </Text>
        ),
      },
    ],
    [t],
  );

  if (
    !search &&
    phase === "ready" &&
    !listQuery.isPlaceholderData &&
    templates?.length === 0
  ) {
    return (
      <EmptyState
        icon={FiMail}
        title={t("templates.emptyTitle")}
        description={t("templates.emptyDescription")}
        actionLabel={t("templates.new")}
        onAction={onNew}
      />
    );
  }

  return (
    <Panel
      {...refreshFeedback(listQuery.isPlaceholderData)}
      title={
        <Flex align="center" gap="2">
          {t("templates.all")}
          {!listQuery.hasNextPage && phase === "ready" && (
            <CountBadge count={templates?.length ?? 0} variant="subtle" />
          )}
        </Flex>
      }
      actions={
        <Box w={{ base: "full", md: "260px" }}>
          <FilterBar
            size="sm"
            maxLength={PICKER_SEARCH_MAX_LENGTH}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder={t("templates.search")}
          />
        </Box>
      }
      // Fills what the header leaves of the page; the table scrolls inside.
      flexGrow={1}
      flexBasis="0px"
      minH="360px"
    >
      {isError && !templates ? (
        <EmptyState
          icon={FiMail}
          title={t("templates.loadError")}
          description={t("templates.loadErrorDescription")}
          actionLabel={t("campaigns.retry")}
          actionDisabled={retryBlocked || listQuery.isFetching}
          onAction={() => void refetch()}
        />
      ) : phase !== "ready" ? (
        <TableSkeleton phase={phase} columns={4} hasAvatar={false} />
      ) : (
        <DataTable
          columns={columns}
          rows={templates ?? []}
          footer={
            listQuery.hasNextPage ? (
              <LoadMoreFooter
                isLoading={listQuery.isFetching}
                failed={listQuery.isFetchNextPageError}
                onLoadMore={() => void listQuery.fetchNextPage()}
              />
            ) : undefined
          }
          getRowId={getRowId}
          ariaLabel={t("templates.title")}
          onRowClick={onOpen}
          rowHeight="64px"
          minWidth="740px"
          empty={
            <EmptyState
              icon={FiSearch}
              title={t("templates.noResults")}
              description={t("templates.noResultsDescription")}
              size="sm"
            />
          }
        />
      )}
    </Panel>
  );
}
