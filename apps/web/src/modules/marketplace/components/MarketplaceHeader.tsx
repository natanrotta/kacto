import { Box, Flex, Tabs, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FiCompass, FiCheckCircle, FiStore } from "@/design-system/foundations/icons";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { PageIconTile } from "@/design-system/layout/PageIconTile";

interface MarketplaceHeaderProps {
  installed: boolean;
  count?: number;
  search: string;
  onSearch: (value: string) => void;
  onSwitch: (installed: boolean) => void;
  children: ReactNode;
}

const VIEWS = ["explore", "installed"] as const;
const GUTTER = { base: 4, md: 6 } as const;

export function MarketplaceHeader({
  installed,
  count,
  search,
  onSearch,
  onSwitch,
  children,
}: MarketplaceHeaderProps) {
  const { t } = useTranslation("marketplace");
  const view = installed ? "installed" : "explore";
  return (
    <Tabs.Root
      value={view}
      onValueChange={({ value }) => onSwitch(value === "installed")}
      variant="plain"
      display="flex"
      flexDirection="column"
      flex="1"
      minH="0"
      unmountOnExit
    >
      <Flex
        align="center"
        wrap="wrap"
        flexShrink={0}
        px={GUTTER}
        gap={{ base: 2, md: 6 }}
        pt={{ base: 2, md: 0 }}
        bg="bg.shell"
        borderBottomWidth="1px"
        borderColor="border.subtle"
        data-cy="page-header"
      >
        <Flex align="center" gap="2.5">
          <Box css={{ "@media (max-width: 359px)": { display: "none" } }}>
            <PageIconTile icon={FiStore} />
          </Box>
          <Text
            as="h1"
            fontSize={{ base: "xl", md: "2xl" }}
            fontWeight="semibold"
            letterSpacing="tighter"
          >
            {t("page.title")}
          </Text>
        </Flex>
        <Box flex="1" minW="110px" mx="auto" maxW="720px">
          <FilterBar
            searchLabel={t("page.search")}
            searchPlaceholder={t("page.search")}
            searchValue={search}
            onSearchChange={onSearch}
          />
        </Box>
        <Tabs.List
          aria-label={t("page.title")}
          gap={{ base: 5, md: 6 }}
          w={{ base: "full", md: "auto" }}
        >
          {VIEWS.map((key) => (
            <Tabs.Trigger
              key={key}
              value={key}
              px="0.5"
              gap="2"
              fontSize="md"
              h={{ base: "38px", md: "58px" }}
              fontWeight="medium"
              color="text.muted"
              borderRadius="0"
              borderBottomWidth="2px"
              borderColor="transparent"
              _hover={{ color: "text.primary" }}
              _selected={{
                color: "text.brand",
                borderColor: "border.brand",
                fontWeight: "medium",
              }}
            >
              {key === "explore" ? (
                <FiCompass aria-hidden />
              ) : (
                <FiCheckCircle aria-hidden />
              )}
              {t(`page.${key}`)}
              {key === "installed" && count !== undefined && (
                <Box
                  as="span"
                  minW="5"
                  px="1.5"
                  borderRadius="full"
                  fontSize="xs"
                  bg={installed ? "bg.brand.subtle" : "bg.hover"}
                >
                  {count}
                </Box>
              )}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Flex>
      {VIEWS.map((key) => (
        <Tabs.Content
          key={key}
          value={key}
          p="0"
          display="flex"
          flexDirection="column"
          flex="1"
          minH="0"
          px={GUTTER}
          pt={{ base: 3, md: 4 }}
        >
          {key === view ? children : null}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
