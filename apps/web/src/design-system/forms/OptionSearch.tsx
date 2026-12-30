import { useEffect, useRef } from "react";
import { Box, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FilterBar } from "@/design-system/navigation/FilterBar";

import type { useOptionSearch } from "./useOptionSearch";
export function OptionSearch({
  search,
  empty,
}: {
  search: ReturnType<typeof useOptionSearch>;
  empty: boolean;
}) {
  const { t } = useTranslation("common");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // The menu takes focus when mounted. Hand it to the input after positioning.
    const frame = requestAnimationFrame(() =>
      ref.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <Box
      position="sticky"
      top="-1.5"
      zIndex={1}
      bg="bg.panel"
      mx="-1.5"
      mt="-1.5"
      mb="1"
      borderBottomWidth="1px"
      borderColor="border.subtle"
      p="2"
    >
      <FilterBar
        size="sm"
        inputRef={ref}
        searchValue={search.term}
        onSearchChange={search.setTerm}
        onKeyDown={(e) => {
          if (e.key === "Escape" || e.key === "Tab") return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.currentTarget
              .closest<HTMLElement>('[role="menu"],[role="listbox"]')
              ?.focus({ preventScroll: true });
            return;
          }
          e.stopPropagation();
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget
              .closest('[role="menu"],[role="listbox"]')
              ?.querySelector<HTMLElement>(
                '[role^="menuitem"]:not([data-disabled]),[role="option"]:not([data-disabled])',
              )
              ?.click();
          }
        }}
      />

      {empty && (
        <Text
          role="status"
          px="2"
          pt="2"
          textStyle="caption"
          color="text.muted"
        >
          {t("filter.noResultsHint")}
        </Text>
      )}
    </Box>
  );
}
