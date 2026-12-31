import { Box, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { useQuickTextSuggestions } from "@/modules/conversations/hooks/useQuickTextSuggestions";

export function QuickTextSuggestions({
  menu,
}: {
  menu: ReturnType<typeof useQuickTextSuggestions>;
}) {
  const { t } = useTranslation("conversations");
  const { active, selected, items, result } = menu;
  if (!active) return null;
  return (
    <Box
      ref={menu.list}
      role="listbox"
      aria-label={t("quick.list")}
      id={menu.id}
      position="absolute"
      zIndex="dropdown"
      bottom="calc(100% + 6px)"
      left="0"
      w="340px"
      maxW="full"
      maxH="min(288px, 38vh)"
      overflowY="auto"
      bg="bg.surface"
      shadow="lg"
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="xl"
      p="1"
      onMouseDown={(event) => event.preventDefault()}
      onScroll={(event) => {
        const el = event.currentTarget;
        if (
          active.query &&
          result.hasNextPage &&
          !result.isFetching &&
          el.scrollHeight - el.scrollTop - el.clientHeight < 50
        )
          void result.fetchNextPage();
      }}
    >
      {items.map((item, i) => (
        <Box
          key={item.id}
          id={menu.id + "-" + i}
          role="option"
          aria-selected={i === selected}
          aria-disabled={!menu.fits(item)}
          onMouseEnter={() => menu.setIndex(i)}
          onClick={() => menu.choose(item)}
          px="3"
          py="2"
          cursor={menu.fits(item) ? "pointer" : "not-allowed"}
          borderRadius="md"
          bg={selected === i ? "bg.brand.subtle" : "transparent"}
        >
          <Text fontWeight="medium" fontSize="sm" truncate>
            {item.title}
          </Text>
          <Flex gap="2" fontSize="xs" color="text.muted">
            <Text flexShrink={0}>/{item.shortcut}</Text>
            <Text truncate>
              {menu.fits(item) ? item.body : t("quick.long")}
            </Text>
          </Flex>
        </Box>
      ))}
      {!items.length && (
        <Text p="3" color="text.muted" fontSize="sm">
          {t(
            menu.busy
              ? "quick.loading"
              : result.isError
                ? "quick.error"
                : active.query
                  ? "quick.noMatch"
                  : "quick.empty",
          )}
        </Text>
      )}
    </Box>
  );
}
