import { useCallback, useMemo, useState } from "react";
import { Box, Flex, Grid } from "@chakra-ui/react";
import { MARKETPLACE_AREAS } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useMarketplaceModels } from "@/modules/marketplace/application/query/useMarketplace";
import { ModelCard } from "@/modules/marketplace/presentation/components/ModelCard";
import { ModelModal } from "@/modules/marketplace/presentation/components/ModelModal";
import {
  type AreaFilter,
  filterModels,
} from "@/modules/marketplace/presentation/utils/filterModels";
import { FiBriefcase, FiSearch, FiStore } from "@/shared/components/icons";
import { EntityCardSkeleton } from "@/shared/components/skeletons/EntityCardSkeleton";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { FilterBar } from "@/shared/components/ui/FilterBar";
import { FilterMenu } from "@/shared/components/ui/FilterMenu";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";

const MODEL_PARAM = "model";
const COLUMNS = "repeat(auto-fill, minmax(min(100%, 280px), 1fr))";

/**
 * Marketplace: ready-made models of the whole app, applied to the account in
 * one click. The model open in the modal is in the URL (`?model=<key>`), so a
 * link opens it.
 */
export function MarketplacePage() {
  const { t } = useTranslation("marketplace");
  const [params, setParams] = useSearchParams();
  const opened = params.get(MODEL_PARAM);
  const query = useMarketplaceModels();
  const [search, setSearch] = useState("");
  const [area, setArea] = useState<AreaFilter>("all");
  const visible = useMemo(
    () => filterModels(query.data ?? [], search, area),
    [query.data, search, area],
  );
  const areaOptions = useMemo(
    () =>
      (["all", ...MARKETPLACE_AREAS] as const).map((value) => ({
        value,
        label: t(`areas.${value}`),
      })),
    [t],
  );

  const setOpened = useCallback(
    (key: string | null) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (key === null) next.delete(MODEL_PARAM);
          else next.set(MODEL_PARAM, key);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const clearFilters = () => {
    setSearch("");
    setArea("all");
  };

  return (
    <>
      <PageHeader
        icon={FiStore}
        title={t("page.title")}
        description={t("page.description")}
        count={query.data ? visible.length : undefined}
        actions={
          <Flex gap="2" align="center" wrap="wrap">
            <Box w={{ base: "full", sm: "240px" }}>
              <FilterBar
                size="sm"
                searchValue={search}
                onSearchChange={setSearch}
                searchPlaceholder={t("page.search")}
              />
            </Box>
            <FilterMenu
              label={t("page.area")}
              icon={FiBriefcase}
              value={area}
              allValue="all"
              options={areaOptions}
              onChange={setArea}
              dataCy="marketplace-area"
            />
          </Flex>
        }
      />
      <Box pb="10">
        {query.isError ? (
          <RetryNotice
            title={t("loadError.title")}
            description={t("loadError.description")}
            retryLabel={t("loadError.retry")}
            onRetry={() => void query.refetch()}
          />
        ) : query.isPending ? (
          <Grid
            templateColumns={COLUMNS}
            gap="4"
            aria-hidden
            data-cy="marketplace-skeleton"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <EntityCardSkeleton key={index} />
            ))}
          </Grid>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={FiSearch}
            size="sm"
            title={t("empty.title")}
            description={t("empty.description")}
            actionLabel={t("empty.clear")}
            onAction={clearFilters}
          />
        ) : (
          <Grid as="ul" listStyleType="none" templateColumns={COLUMNS} gap="4">
            {visible.map((model) => (
              <Box as="li" key={model.key} minW={0}>
                <ModelCard model={model} onOpen={setOpened} />
              </Box>
            ))}
          </Grid>
        )}
      </Box>
      {opened ? (
        <ModelModal
          key={opened}
          modelKey={opened}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </>
  );
}
