import { useEffect, useRef } from "react";
import { Box, Flex, Icon, Input, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiSearch } from "@/design-system/foundations/icons";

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
    <Box position="sticky" top="-1.5" zIndex={1} bg="bg.panel" pb="1.5">
      <Flex
        align="center"
        gap="2"
        px="2"
        borderBottomWidth="1px"
        borderColor="border.subtle"
      >
        <Icon boxSize="3.5" color="text.muted">
          <FiSearch />
        </Icon>
        <Input
          ref={ref}
          variant="flushed"
          border="0"
          focusVisibleRing="none"
          size="sm"
          autoComplete="off"
          aria-label={t("filter.searchPlaceholder")}
          placeholder={t("filter.searchPlaceholder")}
          value={search.term}
          onChange={(e) => search.setTerm(e.target.value)}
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
      </Flex>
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
