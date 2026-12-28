import { SectionSidebar } from "@/shared/components/ui/SectionSidebar";
import {
  useLayoutEffect,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Box,
  Flex,
  Grid,
  Skeleton,
  Tabs,
  Text,
  useMediaQuery,
} from "@chakra-ui/react";
import {
  canUseMarketplaceKind,
  MARKETPLACE_KINDS,
  type MarketplaceKind,
  type MarketplaceArea,
} from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { FeatureContext } from "@/core/access/FeatureContext";
import { useAuth } from "@/modules/auth";
import { useMarketplaceModels } from "@/modules/marketplace/application/query/useMarketplace";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { CatalogFilters } from "@/modules/marketplace/presentation/components/CatalogFilters";
import { CatalogGrid } from "@/modules/marketplace/presentation/components/CatalogGrid";
import { FeaturedModels } from "@/modules/marketplace/presentation/components/FeaturedModels";
import { MarketplaceHeader } from "@/modules/marketplace/presentation/components/MarketplaceHeader";
import { ModelModal } from "@/modules/marketplace/presentation/components/ModelModal";
import {
  filterModels,
  type ModelFilters,
  NO_FILTERS,
} from "@/modules/marketplace/presentation/utils/filterModels";
import {
  MODEL_PARAM,
  TAB_PARAM,
} from "@/modules/marketplace/presentation/utils/modelPath";
import { KIND_ICONS } from "@/modules/marketplace/presentation/utils/kindIcons";
import { FiDownload, FiGrid, FiSearch } from "@/shared/components/icons";
import { useDebounce } from "@/shared/hooks/useDebounce";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import {
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";

const leadAreas: Partial<Record<MarketplaceKind, MarketplaceArea>> = {
  kits: "service",
  pipeline: "sales",
  customFields: "postSale",
  tags: "operations",
  emails: "marketing",
  agents: "service",
};

// The API groups the catalogue by type. Alternate modules on the discovery
// page so the first screen is representative, keeping each module in order.
function discoveryOrder(models: MarketplaceModel[]) {
  const groups = MARKETPLACE_KINDS.map((kind) => {
    const items = models.filter((model) => model.kind === kind);
    // Start with different business areas and leave the banner kit for later.
    const first = items.findIndex((model) => model.area === leadAreas[kind]);
    if (first > 0) items.unshift(...items.splice(first, 1));
    return items;
  });
  const result: MarketplaceModel[] = [];
  const rows = Math.max(...groups.map((group) => group.length));
  for (let i = 0; i < rows; i++) {
    for (const group of groups) {
      const model = group[i];
      if (model) result.push(model);
    }
  }
  return result;
}

export function MarketplacePage() {
  const { t } = useTranslation("marketplace");
  const [params, setParams] = useSearchParams();
  const opened = params.get(MODEL_PARAM);
  const installed = params.get("view") === "installed";
  const query = useMarketplaceModels();
  const [{ search: typed, area, shape, intent }, setFilters] =
    useState(NO_FILTERS);
  const settled = useDebounce(typed.trim(), 300);
  const search = typed.trim() ? settled : "";
  const filters = useMemo(
    () => ({ area, shape, intent, search }),
    [area, shape, intent, search],
  );
  const list = useRef<HTMLDivElement>(null);
  const [horizontal, compact] = useMediaQuery(
    ["(max-width: 991px)", "(max-width: 991px) and (max-height: 640px)"],
    {
      ssr: false,
    },
  );
  const features = useContext(FeatureContext);
  const role = useAuth().user?.active?.role ?? "USER";
  const kinds = useMemo(
    () =>
      MARKETPLACE_KINDS.filter((kind) =>
        canUseMarketplaceKind(kind, { features: [...features], role }),
      ),
    [features, role],
  );
  const kind = kinds.find((each) => each === params.get(TAB_PARAM)) ?? "all";
  const catalog = useMemo(
    () => (query.data ?? []).filter((model) => kinds.includes(model.kind)),
    [kinds, query.data],
  );
  const library = useMemo(
    () =>
      catalog
        .filter((model) => model.lastApplied)
        .sort((a, b) =>
          (b.lastApplied?.at ?? "").localeCompare(a.lastApplied?.at ?? ""),
        ),
    [catalog],
  );
  const matching = useMemo(
    () => filterModels(installed ? library : catalog, filters),
    [catalog, library, installed, filters],
  );
  const visible = useMemo(() => {
    if (kind !== "all") return matching.filter((model) => model.kind === kind);
    return installed ? matching : discoveryOrder(matching);
  }, [installed, matching, kind]);
  const modules = (["all", ...kinds] as const).map((value) => ({
    value,
    label: value === "all" ? t("page.all") : t(`kinds.${value}`),
    count:
      value === "all"
        ? matching.length
        : matching.filter((model) => model.kind === value).length,
  }));

  const update = useCallback(
    (changes: Record<string, string | null>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  const open = useCallback(
    (key: string, configure = false) => {
      update({ [MODEL_PARAM]: key, setup: configure ? "1" : null });
    },
    [update],
  );
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [filters, kind, installed]);
  const filterBy = (change: Partial<ModelFilters>) => {
    setFilters((current) => ({ ...current, ...change }));
  };
  const setKind = (value: string) => {
    update({ [TAB_PARAM]: value === "all" ? null : value });
    filterBy({ shape: "all", intent: "all" });
  };
  const switchView = (next: boolean) => {
    update({ view: next ? "installed" : null, [TAB_PARAM]: null });
    filterBy(NO_FILTERS);
  };
  const noInstalls = installed && library.length === 0;
  const title =
    kind !== "all"
      ? t(`kinds.${kind}`)
      : t(installed ? "page.library" : "page.catalog");
  const showBanner = !installed;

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
        count={query.data ? library.length : undefined}
        search={typed}
        onSearch={(search) => filterBy({ search })}
        onSwitch={switchView}
      >
        {query.isError ? (
          <RetryNotice
            title={t("loadError.title")}
            description={t("loadError.description")}
            retryLabel={t("loadError.retry")}
            onRetry={() => void query.refetch()}
          />
        ) : query.isPending ? (
          <Grid
            overflow="hidden"
            templateColumns={{ base: "1fr", md: "repeat(3, 1fr)" }}
            gap="5"
            aria-hidden
            data-cy="marketplace-skeleton"
          >
            {showBanner && (
              <Skeleton gridColumn="1/-1" h="230px" borderRadius="2xl" />
            )}
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} h="210px" borderRadius="xl" />
            ))}
          </Grid>
        ) : noInstalls ? (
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
                    icon: value === "all" ? FiGrid : KIND_ICONS[value],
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
