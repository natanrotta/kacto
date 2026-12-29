import { type KeyboardEvent, type ReactNode, useId, useState } from "react";

import { useTranslation } from "react-i18next";

export interface SearchSelectProps<T> {
  label: string;
  /** What the field says with nothing chosen. */
  placeholder: string;
  searchPlaceholder: string;
  maxLength?: number;
  /** What the field shows closed: the choice (or the chips of the choices);
   *  `null` shows the placeholder. */
  value: ReactNode | null;
  /** The search typed; the caller asks the server with it (debounced). */
  search: string;
  onSearchChange: (search: string) => void;
  /** The options read so far, page after page. */
  items: T[];
  /** Heading for consecutive options in the same group. */
  groupBy?: (item: T) => string;
  listHeader?: ReactNode;
  getKey: (item: T) => string;
  /** The option's content: a name and, under it, a line that says more. */
  renderItem: (item: T) => ReactNode;
  isSelected: (item: T) => boolean;
  /** One choice closes the list; several (`isMultiple`) keep it open. */
  onSelect: (item: T) => void;
  isMultiple?: boolean;
  /** The first page is on its way. */
  isLoading?: boolean;
  /** There is a next page, asked for as the end of the list comes into view. */
  hasMore?: boolean;
  loadFailed?: boolean;
  retryAt?: number;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  /** "Novo motivo": the footer that makes a new option from a name. Without
   *  `onCreate` there is no footer. */
  createLabel?: string;
  /** Makes the option named and picks it. Return false to keep the draft on error. */
  onCreate?: (label: string) => Promise<unknown> | void;
  isCreating?: boolean;
  /** A label typed that an option already has: not offered to make again. */
  hasLabel?: (label: string) => boolean;
  emptyText: string;
  isInvalid?: boolean;
  isDisabled?: boolean;
  /** The list opened or closed: the caller reads the options only when open. */
  onOpenChange?: (open: boolean) => void;
  "data-cy"?: string;
}
export function useSearchSelect<T>({
  label,
  placeholder,
  searchPlaceholder,
  value,
  search,
  onSearchChange,
  items,
  groupBy,
  listHeader,
  getKey,
  renderItem,
  isSelected,
  onSelect,
  isMultiple = false,
  isLoading = false,
  hasMore = false,
  loadFailed = false,
  retryAt,
  isLoadingMore = false,
  onLoadMore,
  createLabel,
  onCreate,
  isCreating = false,
  hasLabel,
  emptyText,
  isInvalid = false,
  isDisabled = false,
  onOpenChange,
  "data-cy": dataCy,
}: SearchSelectProps<T>) {
  const { t } = useTranslation("common");
  const labelId = useId();
  const [open, setOpen] = useState(false);
  /** The footer turned into a field for the new option's name. */
  const [naming, setNaming] = useState<string | null>(null);
  const typed = search.trim();
  const offersTyped =
    Boolean(onCreate) && typed !== "" && !(hasLabel?.(typed) ?? false);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
    if (!next) {
      onSearchChange("");
      setNaming(null);
    }
  };

  const create = async (name: string) => {
    const label = name.trim();
    if (!label || !onCreate || isCreating || hasLabel?.(label)) return;
    if ((await onCreate(label)) === false) return;
    setNaming(null);
    if (isMultiple) onSearchChange("");
    else changeOpen(false);
  };

  const onNamingKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void create(naming ?? "");
    } else if (event.key === "Escape") {
      event.stopPropagation();
      setNaming(null);
    }
  };
  return {
    label,
    placeholder,
    searchPlaceholder,
    value,
    search,
    onSearchChange,
    items,
    groupBy,
    listHeader,
    getKey,
    renderItem,
    isSelected,
    onSelect,
    isMultiple,
    isLoading,
    hasMore,
    loadFailed,
    retryAt,
    isLoadingMore,
    onLoadMore,
    createLabel,
    onCreate,
    isCreating,
    emptyText,
    isInvalid,
    isDisabled,
    dataCy,
    t,
    labelId,
    open,
    naming,
    setNaming,
    typed,
    offersTyped,
    changeOpen,
    create,
    onNamingKey,
  };
}
