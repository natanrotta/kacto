import { useCallback, useContext, useMemo, useState } from "react";
import { Box, Flex, Grid, Stack, Text } from "@chakra-ui/react";
import {
  canUseMarketplaceKind,
  MARKETPLACE_AGENT_PROFILES,
  MARKETPLACE_AREAS,
  MARKETPLACE_EMAIL_INTENTS,
  MARKETPLACE_KINDS,
} from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { FeatureContext } from "@/core/access/FeatureContext";
import { useAuth } from "@/modules/auth";
import { useMarketplaceModels } from "@/modules/marketplace/application/query/useMarketplace";
import { ModelCard } from "@/modules/marketplace/presentation/components/ModelCard";
import { ModelModal } from "@/modules/marketplace/presentation/components/ModelModal";
import {
  EMAIL_SHAPES,
  emailShapeOf,
} from "@/modules/marketplace/presentation/utils/emailShape";
import {
  filterModels,
  type ModelFilters,
  NO_FILTERS,
} from "@/modules/marketplace/presentation/utils/filterModels";
import {
  MODEL_PARAM,
  TAB_PARAM,
} from "@/modules/marketplace/presentation/utils/modelPath";
import {
  FiBriefcase,
  FiFilter,
  FiMail,
  FiSearch,
  FiStore,
} from "@/shared/components/icons";
import { EntityCardSkeleton } from "@/shared/components/skeletons/EntityCardSkeleton";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { FilterBar } from "@/shared/components/ui/FilterBar";
import { FilterMenu } from "@/shared/components/ui/FilterMenu";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { PageTabs } from "@/shared/components/ui/PageTabs";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import {
  PAGE_GUTTER_TOP,
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";

const COLUMNS = "repeat(auto-fill, minmax(min(100%, 280px), 1fr))";

/**
 * Marketplace: ready-made models of the whole app, applied to the account in
 * one click. Each kind of model is a tab (`?tab=`), and the model open in the
 * modal is in the URL too (`?model=<key>`), so a link opens it.
 */
export function MarketplacePage() {
  const { t } = useTranslation("marketplace");
  const [params, setParams] = useSearchParams();
  const opened = params.get(MODEL_PARAM);
  const query = useMarketplaceModels();
  const [filters, setFilters] = useState(NO_FILTERS);
  const filterBy = (change: Partial<ModelFilters>) =>
    setFilters((current) => ({ ...current, ...change }));
  const features = useContext(FeatureContext);
  const role = useAuth().user?.active?.role ?? "USER";
  const kinds = useMemo(
    () =>
      MARKETPLACE_KINDS.filter((kind) =>
        canUseMarketplaceKind(kind, { features: [...features], role }),
      ),
    [features, role],
  );
  const kind = kinds.find((each) => each === params.get(TAB_PARAM)) ?? kinds[0];
  const matching = useMemo(
    () => filterModels(query.data ?? [], filters),
    [query.data, filters],
  );
  const visible = matching.filter((model) => model.kind === kind);
  // Custom fields are for contacts or for deals, an e-mail is of a format or a
  // series, and an agent has a profile: each has its own heading.
  const groups =
    kind === "customFields"
      ? (["contact", "deal"] as const).map((record) => ({
          title: t(`records.${record}`),
          help: null,
          models: visible.filter(({ fieldTemplates }) =>
            fieldTemplates?.some((template) => template.record === record),
          ),
        }))
      : kind === "emails"
        ? EMAIL_SHAPES.map((shape) => ({
            title: t(`emails.shapes.${shape}`),
            help: t(`emails.shapeHelp.${shape}`),
            models: visible.filter((model) => emailShapeOf(model) === shape),
          }))
        : kind === "agents"
          ? MARKETPLACE_AGENT_PROFILES.map((profile) => ({
              title: t(`agents.profiles.${profile}`),
              help: t(`agents.profileHelp.${profile}`),
              models: visible.filter(
                ({ agents: [agent] = [] }) => agent?.profile === profile,
              ),
            }))
          : [{ title: null, help: null, models: visible }];
  const hasModels = query.data !== undefined;
  const tabs = useMemo(
    () =>
      kinds.map((value) => ({
        value,
        label: t(`kinds.${value}`),
        count: hasModels
          ? matching.filter((model) => model.kind === value).length
          : undefined,
      })),
    [kinds, matching, hasModels, t],
  );
  const areaOptions = useMemo(
    () =>
      (["all", ...MARKETPLACE_AREAS] as const).map((value) => ({
        value,
        label: t(`areas.${value}`),
      })),
    [t],
  );
  const shapeOptions = useMemo(
    () =>
      (["all", ...EMAIL_SHAPES] as const).map((value) => ({
        value,
        label: t(`emails.shapes.${value}`),
      })),
    [t],
  );
  const intentOptions = useMemo(
    () =>
      (["all", ...MARKETPLACE_EMAIL_INTENTS] as const).map((value) => ({
        value,
        label: t(`emails.intents.${value}`),
      })),
    [t],
  );

  const setParam = useCallback(
    (name: string, value: string | null) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value === null) next.delete(name);
          else next.set(name, value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const setOpened = useCallback(
    (key: string | null) => setParam(MODEL_PARAM, key),
    [setParam],
  );
  const setTab = useCallback(
    (value: string) => setParam(TAB_PARAM, value),
    [setParam],
  );

  return (
    <>
      <PageHeader
        icon={FiStore}
        title={t("page.title")}
        description={t("page.description")}
        actions={
          <Flex gap="2" align="center" wrap="wrap">
            <Box w={{ base: "full", sm: "240px" }}>
              <FilterBar
                size="sm"
                searchValue={filters.search}
                onSearchChange={(search) => filterBy({ search })}
                searchPlaceholder={t("page.search")}
              />
            </Box>
            <FilterMenu
              label={t("page.area")}
              icon={FiBriefcase}
              value={filters.area}
              allValue="all"
              options={areaOptions}
              onChange={(area) => filterBy({ area })}
              dataCy="marketplace-area"
            />
            {kind === "emails" ? (
              <>
                <FilterMenu
                  label={t("emails.format")}
                  icon={FiMail}
                  value={filters.shape}
                  allValue="all"
                  options={shapeOptions}
                  onChange={(shape) => filterBy({ shape })}
                  dataCy="marketplace-email-shape"
                />
                <FilterMenu
                  label={t("emails.intent")}
                  icon={FiFilter}
                  value={filters.intent}
                  allValue="all"
                  options={intentOptions}
                  onChange={(intent) => filterBy({ intent })}
                  dataCy="marketplace-email-intent"
                />
              </>
            ) : null}
          </Flex>
        }
      />
      <Box mx={PAGE_GUTTER_X_BLEED} mt={PAGE_GUTTER_TOP_BLEED} pb="10">
        <PageTabs
          items={tabs}
          value={kind ?? ""}
          onChange={setTab}
          ariaLabel={t("page.kinds")}
          px={PAGE_GUTTER_X}
        >
          <Box px={PAGE_GUTTER_X} pt={PAGE_GUTTER_TOP}>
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
                onAction={() => setFilters(NO_FILTERS)}
              />
            ) : (
              <Stack gap="8">
                {groups
                  .filter(({ models }) => models.length > 0)
                  .map(({ title, help, models }) => (
                    <Stack key={title} as="section" gap="4">
                      {title ? (
                        <Stack gap="0.5">
                          <Text as="h2" textStyle="label" color="text.primary">
                            {title}
                          </Text>
                          {help ? (
                            <Text textStyle="caption" color="text.muted">
                              {help}
                            </Text>
                          ) : null}
                        </Stack>
                      ) : null}
                      <Grid
                        as="ul"
                        listStyleType="none"
                        templateColumns={COLUMNS}
                        gap="4"
                      >
                        {models.map((model) => (
                          <Box as="li" key={model.key} minW={0}>
                            <ModelCard model={model} onOpen={setOpened} />
                          </Box>
                        ))}
                      </Grid>
                    </Stack>
                  ))}
              </Stack>
            )}
          </Box>
        </PageTabs>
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
