import { useState } from "react";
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
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import {
  FiFileText,
  FiFilter,
  FiHome,
  FiMessageCircle,
  FiRefreshCw,
  FiSmartphone,
} from "@/shared/components/icons";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import { SegmentedControl } from "@/shared/components/ui/SegmentedControl";
import { Panel } from "@/shared/components/ui/Panel";
import { useHome } from "../hooks/useHome";
import { useHomeFilters } from "../hooks/useHomeFilters";
import { ActiveFilters, HomeFiltersDrawer } from "../components/HomeFilters";
import { MessageChart } from "../components/MessageChart";
import { PeriodMetrics } from "../components/PeriodMetrics";
import { Operations, CampaignList } from "../components/Operations";
import { PipelinePanel } from "../components/PipelinePanel";

const RowLink = chakra(Link);

export function HomePage() {
  const { t, i18n } = useTranslation("home");
  const navigate = useNavigate();
  const [editing, edit] = useState(false);
  const { range, setRange, filters, reset, apply } = useHomeFilters();
  const {
    account,
    overview,
    unread,
    pending,
    error,
    refresh,
    waitingForCounts,
  } = useHome(filters);
  const { data, isFetching } = overview;
  const {
    contacts,
    email,
    campaigns,
    pipeline,
    devices,
    approvedTemplates,
    messages,
    ai,
  } = data ?? {};
  const days = filters.from ? (data?.days.length ?? 0) : Number(range);
  const rows = [
    {
      icon: FiMessageCircle,
      label: t("unread"),
      value: unread,
      to: ROUTE_PATHS.inbox,
    },
    {
      icon: FiSmartphone,
      label: t("connected"),
      value:
        devices &&
        t("ratio", { active: devices.connected, total: devices.total }),
      to: ROUTE_PATHS.devices,
    },
    {
      icon: FiFileText,
      label: t("approved"),
      value: approvedTemplates,
      to: ROUTE_PATHS.templates,
    },
  ].filter((row) => row.value !== undefined);
  const hasPeriod = !!(
    contacts ||
    pipeline ||
    email ||
    messages ||
    ai?.agents.length
  );
  const hasContent = hasPeriod || !!(rows.length || ai || campaigns);
  const hasFilters = Object.keys(filters).length > 0;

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
              <FiRefreshCw />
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
        aria-busy={isFetching}
        opacity={overview.isPlaceholderData ? 0.6 : 1}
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
          <>
            <Skeleton h="150px" borderRadius="2xl" />
            <Skeleton h="368px" borderRadius="2xl" />
          </>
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
