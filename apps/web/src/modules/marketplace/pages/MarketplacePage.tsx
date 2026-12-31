import { useLoadingPhase } from "@/design-system/motion";
import { SectionSidebar } from "@/design-system/navigation/SectionSidebar";

import { CatalogSkeleton } from "../components/CatalogSkeleton";
import { Box, Flex, Tabs, Text } from "@chakra-ui/react";

import { CatalogFilters } from "@/modules/marketplace/components/CatalogFilters";
import { CatalogGrid } from "@/modules/marketplace/components/CatalogGrid";
import { FeaturedModels } from "@/modules/marketplace/components/FeaturedModels";
import { MarketplaceHeader } from "@/modules/marketplace/components/MarketplaceHeader";
import { ModelModal } from "@/modules/marketplace/components/ModelModal";
import { NO_FILTERS } from "@/modules/marketplace/utils/filterModels";
import { MODEL_PARAM } from "@/modules/marketplace/utils/modelPath";
import { MODEL_MARKS } from "@/modules/marketplace/components/ModelIcon";
import {
  FiDownload,
  FiGrid,
  FiSearch,
} from "@/design-system/foundations/icons";

import { EmptyState } from "@/design-system/feedback/EmptyState";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import {
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";
import { useMarketplacePageController } from "@/modules/marketplace/hooks/useMarketplacePageController";

export function MarketplacePage() {
  const {
    t,
    params,
    opened,
    installed,
    query,
    typed,
    filters,
    list,
    horizontal,
    compact,
    kind,
    catalog,
    library,
    visible,
    modules,
    update,
    open,
    filterBy,
    setKind,
    switchView,
    noInstalls,
    title,
    showBanner,
  } = useMarketplacePageController();
  const phase = useLoadingPhase(query.isPending, "primary");

  return (
    <Flex
      direction="column"
      flex="1 1 0px"
      minH="0"
      overflow="hidden"
      mx={PAGE_GUTTER_X_BLEED}
      mt={PAGE_GUTTER_TOP_BLEED}
      mb={PAGE_GUTTER_TOP_BLEED}
      bg="bg.shell"
      color="text.primary"
    >
      <MarketplaceHeader
        installed={installed}
        count={phase === "ready" && query.data ? library.length : undefined}
        search={typed}
        onSearch={(search) => filterBy({ search })}
        onSwitch={switchView}
      >
        {phase === "ready" && query.isError && (
          <Box mb="3">
            <RetryNotice
              title={t("loadError.title")}
              description={t("loadError.description")}
              retryLabel={t("loadError.retry")}
              onRetry={() => void query.refetch()}
            />
          </Box>
        )}
        {phase !== "ready" ? (
          <CatalogSkeleton phase={phase} showBanner={showBanner} />
        ) : !query.data ? null : noInstalls ? (
          <Box overflowY="auto">
            <EmptyState
              icon={FiDownload}
              title={t("library.empty")}
              description={t("library.hint")}
              actionLabel={t("page.explore")}
              onAction={() => switchView(false)}
            />
          </Box>
        ) : (
          <>
            {showBanner && <FeaturedModels models={catalog} onOpen={open} />}
            <Tabs.Root
              value={kind}
              onValueChange={({ value }) => setKind(value)}
              orientation={horizontal ? "horizontal" : "vertical"}
              unstyled
              display="flex"
              flexDirection={{ base: "column", lg: "row" }}
              flex="1"
              minH="0"
              gap={{ base: 2, lg: 5 }}
              ms={{ lg: "-6" }}
            >
              {!compact && (
                <SectionSidebar
                  tabs
                  dataCy="marketplace"
                  label={t("page.kinds")}
                  value={kind}
                  items={modules.map(({ value, label, count }) => ({
                    value,
                    label,
                    icon: value === "all" ? FiGrid : MODEL_MARKS[value],
                    hint: t("page.modelCount", { count }),
                  }))}
                />
              )}
              <Tabs.Content
                value={kind}
                flex="1"
                p="0"
                minW="0"
                minH="0"
                display="flex"
                flexDirection="column"
              >
                <Flex
                  justify="space-between"
                  align="center"
                  wrap="wrap"
                  gap="2"
                  flexShrink={0}
                  mb="2"
                >
                  <Flex align="baseline" gap="2.5">
                    <Text
                      as="h2"
                      fontSize={{ base: "xl", md: "3xl" }}
                      fontWeight="semibold"
                      letterSpacing="tighter"
                    >
                      {title}
                    </Text>
                    <Text fontSize="md" color="text.muted" aria-live="polite">
                      {visible.length}
                    </Text>
                  </Flex>
                  <CatalogFilters
                    compact={compact}
                    modules={modules}
                    selected={kind}
                    onSelect={setKind}
                    email={kind === "emails"}
                    filters={filters}
                    onChange={filterBy}
                  />
                </Flex>
                <Box
                  ref={list}
                  data-cy="marketplace-list"
                  role="region"
                  aria-label={title}
                  tabIndex={0}
                  flex="1"
                  minH="0"
                  overflowY="auto"
                  overscrollBehavior="contain"
                  mx="-2"
                  px="2"
                  pt="2"
                  pb="6"
                  scrollbarWidth="thin"
                  _focusVisible={{
                    outline: "2px solid",
                    outlineColor: "border.focus",
                    outlineOffset: "-2px",
                  }}
                >
                  {visible.length === 0 ? (
                    <EmptyState
                      icon={FiSearch}
                      size="sm"
                      title={t("empty.title")}
                      description={t("empty.description")}
                      actionLabel={t("empty.clear")}
                      onAction={() => {
                        filterBy(NO_FILTERS);
                        if (
                          !(installed ? library : catalog).some(
                            (model) => model.kind === kind,
                          )
                        )
                          setKind("all");
                      }}
                    />
                  ) : (
                    <CatalogGrid
                      key={JSON.stringify([kind, filters, installed])}
                      models={visible}
                      kind={kind}
                      onOpen={open}
                    />
                  )}
                </Box>
              </Tabs.Content>
            </Tabs.Root>
          </>
        )}
      </MarketplaceHeader>
      {opened && (
        <ModelModal
          key={opened}
          modelKey={opened}
          configure={params.get("setup") === "1"}
          lastApplied={
            catalog.find((model) => model.key === opened)?.lastApplied
          }
          onClose={() => update({ [MODEL_PARAM]: null, setup: null })}
        />
      )}
    </Flex>
  );
}
