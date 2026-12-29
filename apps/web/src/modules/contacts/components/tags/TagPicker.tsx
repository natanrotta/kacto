import { retryDeadline } from "@/core/errors/AppError";

import { Text } from "@chakra-ui/react";

import { TAG_COLORS } from "@pingo/shared-types";
import type { Tag } from "@/modules/contacts/domain/entities/Contact";
import { TagChip } from "@/modules/contacts/components/tags/TagChip";
import { TagDot } from "@/modules/contacts/components/tags/TagDot";

import { SearchSelect } from "@/design-system/forms/SearchSelect";

import { useTagPickerController } from "@/modules/contacts/hooks/useTagPickerController";
import type { TagPickerProps } from "@/modules/contacts/hooks/useTagPickerController";

/** Tags to check and uncheck: the chosen ones as chips in the field, the list
 *  searched on the server 20 at a time, and a new tag made on the spot (in the
 *  next color of the palette), checked at once. */
export function TagPicker(props: TagPickerProps) {
  const {
    label,
    placeholder,
    value,
    known,
    dataCy,
    t,
    showError,
    search,
    setSearch,
    setOpen,
    page,
    create,
    met,
    items,
    chosen,
    toggle,
  } = useTagPickerController(props);

  return (
    <SearchSelect<Tag>
      label={label}
      placeholder={placeholder}
      searchPlaceholder={t("tags.searchPlaceholder")}
      value={
        chosen.length > 0
          ? chosen.map((tag) => (
              <TagChip key={tag.id} label={tag.label} color={tag.color} />
            ))
          : null
      }
      search={search}
      onSearchChange={setSearch}
      onOpenChange={setOpen}
      items={items}
      getKey={(tag) => tag.id}
      renderItem={(tag) => (
        <>
          <TagDot color={tag.color} />
          <Text fontSize="sm" color="text.primary" truncate>
            {tag.label}
          </Text>
        </>
      )}
      isSelected={(tag) => value.includes(tag.id)}
      onSelect={toggle}
      isMultiple
      isLoading={page.isPending}
      hasMore={page.hasNextPage}
      loadFailed={page.isFetchNextPageError}
      retryAt={retryDeadline(page)}
      isLoadingMore={page.isFetching || page.isPlaceholderData}
      onLoadMore={() => void page.fetchNextPage()}
      createLabel={t("tags.new")}
      onCreate={async (name) => {
        try {
          const color =
            TAG_COLORS[
              (known.length + Object.keys(met).length) % TAG_COLORS.length
            ]!;
          toggle(await create.mutateAsync({ label: name, color }));
        } catch (error) {
          showError(error);
        }
      }}
      isCreating={create.isPending}
      hasLabel={(name) =>
        items.some((tag) => tag.label.toLowerCase() === name.toLowerCase())
      }
      emptyText={t("tags.noResults")}
      data-cy={dataCy}
    />
  );
}
