import { useOptionWindow } from "./useOptionWindow";
import { moveOptionFocus } from "@/design-system/forms/optionFocus";
import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { Fragment } from "react";
import { Box, chakra, Flex, Icon, Stack, Text } from "@chakra-ui/react";
import { FIELD_HEIGHT, fieldBase } from "@pingo/theme";

import {
  PopoverContent,
  PopoverRoot,
  PopoverTrigger,
} from "@/design-system/primitives/popover";
import {
  FiCheck,
  FiChevronDown,
  FiPlus,
  FiSearch,
} from "@/design-system/foundations/icons";
import { useSearchSelect } from "@/design-system/forms/useSearchSelect";
import type { SearchSelectProps } from "@/design-system/forms/useSearchSelect";
export type { SearchSelectProps } from "@/design-system/forms/useSearchSelect";

/**
 * A field that opens a list to pick from: searched on the server, read 20 at a
 * time as it scrolls, and with a footer to make a new option on the spot (the
 * search typed becomes its name, or a name is typed in the footer itself).
 */
export function SearchSelect<T>(props: SearchSelectProps<T>) {
  const {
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
  } = useSearchSelect(props);
  const windowed = useOptionWindow(items, search, 38, groupBy);

  return (
    <Stack gap="1.5" minW={0}>
      <Text
        id={labelId}
        fontSize="xs"
        fontWeight="medium"
        lineHeight="1.4"
        truncate={groupBy ? true : undefined}
        color="text.secondary"
      >
        {label}
      </Text>
      <PopoverRoot
        open={open}
        onOpenChange={({ open: next }) => changeOpen(next)}
        // Inside a modal or a drawer (their focus trap): in place, and fixed
        // so their scroll does not clip it.
        positioning={{
          placement: "bottom-start",
          gutter: 6,
          sameWidth: true,
          strategy: "fixed",
        }}
        initialFocusEl={() =>
          document.querySelector<HTMLInputElement>(
            `[data-search-of="${labelId}"]`,
          )
        }
        lazyMount
        unmountOnExit
      >
        <PopoverTrigger asChild>
          <chakra.button
            type="button"
            aria-haspopup="listbox"
            aria-labelledby={labelId}
            aria-invalid={isInvalid || undefined}
            disabled={isDisabled}
            // The same box as a text input or a select beside it in a form;
            // it only grows when the chips of a multiple choice wrap.
            {...fieldBase}
            display="flex"
            alignItems="center"
            gap="2"
            w="full"
            minH={FIELD_HEIGHT}
            px="2.5"
            py="1"
            textAlign="start"
            borderColor={isInvalid ? "status.error.fg" : "border.default"}
            _expanded={{
              borderColor: "border.focus",
              boxShadow: "input-focus",
            }}
            data-cy={dataCy}
          >
            <Flex flex="1" minW={0} align="center" gap="1.5" wrap="wrap">
              {value ?? (
                <Text fontSize="sm" color="text.muted" truncate>
                  {placeholder}
                </Text>
              )}
            </Flex>
            <Icon boxSize="4" color="text.muted" aria-hidden>
              <FiChevronDown />
            </Icon>
          </chakra.button>
        </PopoverTrigger>
        <PopoverContent
          _motionReduce={{ animationName: "none" }}
          portalled={false}
          onKeyDown={(event) => {
            if (!event.defaultPrevented) moveOptionFocus(event);
          }}
          minW={listHeader ? "min(280px, var(--available-width))" : undefined}
          w="var(--reference-width)"
          p="0"
          overflow="hidden"
          borderRadius="xl"
        >
          {listHeader}
          <Flex
            as="label"
            align="center"
            gap="2.5"
            px="3.5"
            h="12"
            borderBottomWidth="1px"
            borderColor="border.subtle"
            cursor="text"
          >
            <Icon boxSize="4" color="text.muted" aria-hidden>
              <FiSearch />
            </Icon>
            <chakra.input
              data-search-input=""
              data-search-of={labelId}
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              maxLength={props.maxLength}
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              flex="1"
              minW={0}
              bg="transparent"
              fontSize="sm"
              color="text.primary"
              outline="none"
              _placeholder={{ color: "text.muted" }}
              autoComplete="off"
            />
          </Flex>
          <Stack
            {...windowed.list}
            role="listbox"
            aria-labelledby={labelId}
            aria-multiselectable={isMultiple || undefined}
            gap="0.5"
            p="1.5"
            minH="20"
            maxH={
              listHeader
                ? "min(320px, var(--available-height) - 92px)"
                : "264px"
            }
            overflowY="auto"
          >
            {isLoading ? (
              <Flex justify="center" align="center" flex="1" minH="16">
                <LoadingIndicator size="sm" muted />
              </Flex>
            ) : items.length === 0 ? (
              <Flex justify="center" align="center" flex="1" minH="16" px="3">
                <Text fontSize="sm" color="text.muted" textAlign="center">
                  {emptyText}
                </Text>
              </Flex>
            ) : (
              windowed.rows.map((item, position) => {
                const index = position + windowed.first;
                const selected = isSelected(item);
                return (
                  <Fragment key={getKey(item)}>
                    {groupBy &&
                      (index === 0 ||
                        groupBy(items[index - 1]) !== groupBy(item)) && (
                        <Text
                          flexShrink={0}
                          textStyle="label"
                          color="text.muted"
                          px="2.5"
                          pt="2"
                          pb="1"
                          truncate
                        >
                          {groupBy(item)}
                        </Text>
                      )}
                    <chakra.button
                      type="button"
                      role="option"
                      data-option-row=""
                      {...windowed.position(index)}
                      flexShrink={0}
                      aria-selected={selected}
                      disabled={isCreating}
                      display="flex"
                      alignItems="center"
                      gap="3"
                      w="full"
                      px="3"
                      py="2"
                      borderRadius="lg"
                      textAlign="start"
                      bg={groupBy && selected ? "bg.brand.subtle" : undefined}
                      _hover={{ bg: "bg.muted" }}
                      _focusVisible={{
                        outline: "2px solid",
                        outlineColor: "border.focus",
                        outlineOffset: "-2px",
                      }}
                      onClick={() => {
                        onSelect(item);
                        if (!isMultiple) changeOpen(false);
                      }}
                    >
                      <Flex flex="1" minW={0} align="center" gap="2.5">
                        {renderItem(item)}
                      </Flex>
                      <Icon
                        boxSize="4"
                        color="text.primary"
                        visibility={selected ? "visible" : "hidden"}
                        aria-hidden
                      >
                        <FiCheck />
                      </Icon>
                    </chakra.button>
                  </Fragment>
                );
              })
            )}
            {!isLoading && windowed.remaining > 0 && (
              <div
                aria-hidden
                style={{ height: windowed.remaining, flexShrink: 0 }}
              />
            )}
            {hasMore && onLoadMore ? (
              <LoadMoreFooter
                failed={loadFailed}
                retryAt={retryAt}
                isLoading={isLoadingMore}
                onLoadMore={onLoadMore}
              />
            ) : null}
          </Stack>
          {onCreate && createLabel ? (
            <Box borderTopWidth="1px" borderColor="border.subtle" p="1.5">
              {naming !== null ? (
                <Flex align="center" gap="2" px="2" h="10">
                  <Icon boxSize="4" color="text.muted" aria-hidden>
                    <FiPlus />
                  </Icon>
                  <chakra.input
                    autoFocus
                    aria-label={createLabel}
                    placeholder={t("searchSelect.namePlaceholder")}
                    maxLength={props.maxLength}
                    value={naming}
                    onChange={(event) => setNaming(event.target.value)}
                    onKeyDown={onNamingKey}
                    flex="1"
                    minW={0}
                    bg="transparent"
                    fontSize="sm"
                    outline="none"
                    _placeholder={{ color: "text.muted" }}
                  />
                  {isCreating ? <LoadingIndicator size="xs" muted /> : null}
                  <chakra.button
                    type="button"
                    fontSize="xs"
                    fontWeight="semibold"
                    color="text.primary"
                    px="2"
                    h="7"
                    borderRadius="md"
                    _hover={{ bg: "bg.muted" }}
                    disabled={
                      !naming.trim() ||
                      props.hasLabel?.(naming.trim()) ||
                      isCreating
                    }
                    _disabled={{ opacity: 0.5 }}
                    onClick={() => void create(naming)}
                  >
                    {t("searchSelect.create")}
                  </chakra.button>
                </Flex>
              ) : (
                <chakra.button
                  type="button"
                  display="flex"
                  alignItems="center"
                  gap="2"
                  w="full"
                  h="10"
                  px="2.5"
                  borderRadius="lg"
                  fontSize="sm"
                  fontWeight="semibold"
                  color="text.primary"
                  textAlign="start"
                  _hover={{ bg: "bg.muted" }}
                  disabled={isCreating}
                  onClick={() =>
                    offersTyped ? void create(typed) : setNaming("")
                  }
                  data-cy="search-select-create"
                >
                  {isCreating ? (
                    <LoadingIndicator size="xs" />
                  ) : (
                    <FiPlus aria-hidden />
                  )}
                  <Text as="span" truncate>
                    {offersTyped
                      ? t("searchSelect.createNamed", { label: typed })
                      : createLabel}
                  </Text>
                </chakra.button>
              )}
            </Box>
          ) : null}
        </PopoverContent>
      </PopoverRoot>
    </Stack>
  );
}
