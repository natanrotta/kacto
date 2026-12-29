import { retryDeadline } from "@/core/errors/AppError";

import { Text } from "@chakra-ui/react";

import type { LostReason } from "@/modules/pipeline/domain/entities/Pipeline";

import { SearchSelect } from "@/design-system/forms/SearchSelect";

import { useLostReasonSelectController } from "@/modules/pipeline/hooks/useLostReasonSelectController";
import type { LostReasonSelectProps } from "@/modules/pipeline/hooks/useLostReasonSelectController";

/** Why a deal was lost: one of the account's reasons, searched, or a new one
 *  made on the spot. */
export function LostReasonSelect(props: LostReasonSelectProps) {
  const {
    value,
    onChange,
    t,
    search,
    setSearch,
    setOpen,
    page,
    create,
    items,
  } = useLostReasonSelectController(props);

  return (
    <SearchSelect<LostReason>
      onOpenChange={setOpen}
      label={t("deals.close.reason")}
      placeholder={t("deals.close.reasonPlaceholder")}
      searchPlaceholder={t("deals.close.reasonSearch")}
      value={
        value ? (
          <Text fontSize="sm" color="text.primary" truncate>
            {value.label}
          </Text>
        ) : null
      }
      search={search}
      onSearchChange={setSearch}
      items={items}
      getKey={(reason) => reason.id}
      renderItem={(reason) => (
        <Text fontSize="sm" color="text.primary" truncate>
          {reason.label}
        </Text>
      )}
      isSelected={(reason) =>
        reason.id === value?.id || reason.label === value?.label
      }
      onSelect={onChange}
      isLoading={page.isPending}
      hasMore={page.hasNextPage}
      loadFailed={page.isFetchNextPageError}
      retryAt={retryDeadline(page)}
      isLoadingMore={page.isFetching || page.isPlaceholderData}
      onLoadMore={() => void page.fetchNextPage()}
      createLabel={t("deals.close.newReason")}
      onCreate={async (label) => onChange(await create.mutateAsync(label))}
      isCreating={create.isPending}
      hasLabel={(label) =>
        items.some((item) => item.label.toLowerCase() === label.toLowerCase())
      }
      emptyText={t("deals.close.noReasons")}
      data-cy="pipeline-lost-reason"
    />
  );
}
