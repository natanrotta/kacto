import { Box, Flex, IconButton, Stack } from "@chakra-ui/react";
import { FiEdit2, FiSearch } from "@/design-system/foundations/icons";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { DayRangeFilterMenu } from "@/design-system/navigation/DayRangeFilterMenu";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { retryDeadline } from "@/core/errors/AppError";
import { ActivityTimeline } from "@/modules/activity";
import { DealNoteField } from "./DealNoteField";
import {
  useDealHistoryTabController,
  type DealHistoryTabProps,
} from "@/modules/pipeline/hooks/useDealHistoryTabController";

export function DealHistoryTab(props: DealHistoryTabProps) {
  const {
    t,
    query,
    data,
    search,
    setSearch,
    range,
    setRange,
    filtered,
    clear,
    writing,
    start,
    trigger,
    editor,
    save,
    cancel,
  } = useDealHistoryTabController(props);
  const empty = filtered && data?.events.length === 0;
  const label = t("deals.history.note.label");
  return (
    <Stack gap="4">
      <Flex align="center" gap="2" wrap="wrap">
        <Box flex="1 1 12rem" minW="0">
          <FilterBar
            size="sm"
            searchPlaceholder={t("deals.history.search")}
            searchValue={search}
            onSearchChange={setSearch}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.preventDefault();
            }}
          />
        </Box>
        <Flex align="center" gap="2" ms="auto">
          <DayRangeFilterMenu
            label={t("deals.history.period")}
            {...range}
            singleDayOnStart
            onChange={(from, to) =>
              setRange({ from: from || null, to: to || null })
            }
            onClear={() => setRange({ from: null, to: null })}
            portalled={false}
            dataCy="deal-history-period"
          />
          <IconButton
            type="button"
            ref={trigger}
            size="sm"
            aria-label={label}
            title={label}
            variant="solid"
            aria-expanded={writing}
            onClick={start}
          >
            <FiEdit2 aria-hidden />
          </IconButton>
        </Flex>
      </Flex>
      {writing ? (
        <DealNoteField
          editor={editor}
          text={props.note}
          onTextChange={props.onNoteChange}
          isAdding={props.isAdding}
          onAdd={() => void save()}
          onCancel={cancel}
        />
      ) : null}
      {empty ? (
        !query.hasNextPage && (
          <EmptyState
            size="sm"
            icon={FiSearch}
            title={t("deals.history.noResults")}
            description={t("deals.history.noResultsHint")}
            actionLabel={t("deals.history.clear")}
            onAction={clear}
          />
        )
      ) : (
        <ActivityTimeline
          query={{
            ...query,
            data,
            isError: query.isError && !query.isFetchNextPageError,
          }}
          emptyDescription={t("deals.history.emptyDescription")}
        />
      )}
      {query.hasNextPage ? (
        <LoadMoreFooter
          failed={query.isFetchNextPageError}
          retryAt={retryDeadline(query)}
          isLoading={query.isFetching}
          onLoadMore={() => void query.fetchNextPage({ cancelRefetch: false })}
        />
      ) : null}
    </Stack>
  );
}
