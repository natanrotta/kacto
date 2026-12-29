import { useRef } from "react";
import { MOTION, refreshFeedback, useCascade } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import {
  Box,
  Button,
  chakra,
  Flex,
  Grid,
  Icon,
  IconButton,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
import { Link } from "react-router-dom";

import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import {
  FiFilter,
  FiHome,
  FiRefreshCw,
} from "@/design-system/foundations/icons";
import { PageHeader } from "@/design-system/layout/PageHeader";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { Panel } from "@/design-system/layout/Panel";

import {
  ActiveFilters,
  HomeFiltersDrawer,
} from "@/modules/home/components/HomeFilters";
import { MessageChart } from "@/modules/home/components/MessageChart";
import { PeriodMetrics } from "@/modules/home/components/PeriodMetrics";
import { Operations, CampaignList } from "@/modules/home/components/Operations";
import { PipelinePanel } from "@/modules/home/components/PipelinePanel";
import { useHomePageController } from "@/modules/home/hooks/useHomePageController";

const RowLink = chakra(Link);

export function HomePage() {
  const {
    t,
    i18n,
    navigate,
    editing,
    edit,
    range,
    setRange,
    filters,
    reset,
    apply,
    account,
    overview,
    pending,
    error,
    refresh,
    waitingForCounts,
    data,
    isFetching,
    email,
    campaigns,
    pipeline,
    messages,
    ai,
    days,
    rows,
    hasPeriod,
    hasContent,
    hasFilters,
  } = useHomePageController();

  const sections = useRef<HTMLDivElement>(null);
  const ready = !!data && hasContent;
  useCascade(sections, ready, (root) => (ready ? root.children : []), {
    y: 6,
    opacity: 0.45,
  });

  return (
    <>
      <PageHeader
        icon={FiHome}
        title={t("title")}
        description={account?.name}
        actions={
          <>
            {hasPeriod && (
              <>
                <SegmentedControl
                  ariaLabel={t("period")}
                  value={filters.from ? "custom" : range}
                  onChange={(value) =>
                    value === "custom" ? edit(true) : setRange(value)
                  }
                  options={[
                    { value: "1", label: t("today") },
                    ...["7", "30"].map((value) => ({
                      value,
                      label: t("days", { count: Number(value) }),
                    })),
                    ...(filters.from
                      ? [{ value: "custom", label: t("customShort") }]
                      : []),
                  ]}
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => edit(true)}
                  aria-label={t("filters")}
                  color={hasFilters ? "text.brand" : undefined}
                >
                  <FiFilter />
                  <Box as="span" hideBelow="sm">
                    {t("filters")}
                  </Box>
                </Button>
              </>
            )}
            <IconButton
              size="sm"
              variant="ghost"
              aria-label={t("refresh")}
              title={t("refresh")}
              disabled={isFetching}
              onClick={refresh}
            >
              <Box
                as="span"
                display="inline-flex"
                _motionSafe={{
                  animation: isFetching
                    ? `kacto-spin 1s linear ${MOTION.pendingDelay}ms infinite`
                    : undefined,
                }}
              >
                <FiRefreshCw />
              </Box>
            </IconButton>
          </>
        }
      />
      <Stack
        w="full"
        pb="6"
        px={{ xl: 2 }}
        pt={{ xl: 2 }}
        gap={{ base: 4, md: 5, xl: 6 }}
        data-cy="home"
        ref={sections}
        {...refreshFeedback(overview.isPlaceholderData)}
        aria-busy={isFetching}
      >
        {error && (
          <RetryNotice
            title={t("error")}
            description={t("errorHint")}
            retryLabel={t("common:actions.retry")}
            onRetry={refresh}
            disabled={isFetching}
          />
        )}
        {hasFilters && !data && error && (
          <Button alignSelf="start" onClick={reset}>
            {t("clearFilters")}
          </Button>
        )}
        {(overview.isPending || (data && !hasContent && waitingForCounts)) && (
          <DelayedSkeleton>
            <Stack gap={5}>
              <Skeleton h="150px" borderRadius="2xl" />
              <Skeleton h="368px" borderRadius="2xl" />
            </Stack>
          </DelayedSkeleton>
        )}
        {data && (
          <>
            {editing && (
              <HomeFiltersDrawer
                filters={filters}
                data={data}
                apply={apply}
                onClose={() => edit(false)}
              />
            )}
            <ActiveFilters
              filters={filters}
              data={data}
              apply={apply}
              reset={reset}
            />
            <PeriodMetrics
              data={data}
              days={days}
              pipelineId={filters.pipelineId}
            />
            {pipeline && (
              <PipelinePanel
                pipeline={pipeline}
                filters={filters}
                apply={apply}
              />
            )}
            {ai && (
              <Operations
                ai={ai}
                pending={pending}
                agentId={filters.agentId}
                days={days}
                admin={account?.role === "ADMIN"}
              />
            )}
            {(messages || email || campaigns) && (
              <Grid
                gap={{ base: 4, md: 5, xl: 6 }}
                templateColumns={{
                  base: "minmax(0,1fr)",
                  lg:
                    messages && (campaigns || email)
                      ? "repeat(2,minmax(0,1fr))"
                      : "minmax(0,1fr)",
                }}
              >
                {messages && (
                  <MessageChart
                    key={range}
                    days={data.days.slice(-days)}
                    messages={messages.slice(-days)}
                  />
                )}
                {(campaigns || email) && (
                  <CampaignList
                    campaigns={campaigns}
                    email={email?.slice(-days)}
                  />
                )}
              </Grid>
            )}
            {rows.length > 0 && (
              <Panel>
                <Flex wrap="wrap" align="center" px="5" py="2" columnGap="6">
                  <Text
                    as="h2"
                    textStyle="sectionTitle"
                    color="text.primary"
                    hideBelow="lg"
                  >
                    {t("now")}
                  </Text>
                  {rows.map(({ icon: Glyph, label, value, to }) => (
                    <RowLink
                      key={to}
                      to={to}
                      display="flex"
                      alignItems="center"
                      gap="3"
                      flex="1 1 225px"
                      minH="44px"
                      color="text.secondary"
                      fontSize="sm"
                      _hover={{ color: "text.brand" }}
                      focusRing="inside"
                    >
                      <Icon boxSize="4" color="text.muted">
                        <Glyph />
                      </Icon>
                      <Box flex={1}>{label}</Box>
                      <Text color="text.primary" fontWeight="semibold">
                        {typeof value === "number"
                          ? value.toLocaleString(i18n.language)
                          : value}
                      </Text>
                    </RowLink>
                  ))}
                </Flex>
              </Panel>
            )}
            {!hasContent && !waitingForCounts && !error && (
              <EmptyState
                icon={FiHome}
                title={t("empty")}
                description={t("emptyHint")}
                actionLabel={t("common:nav.settings")}
                onAction={() => navigate(ROUTE_PATHS.settings)}
              />
            )}
          </>
        )}
      </Stack>
    </>
  );
}
