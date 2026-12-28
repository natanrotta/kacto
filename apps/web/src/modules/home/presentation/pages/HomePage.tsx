import { useState } from "react";
import {
  Box,
  chakra,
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
  FiChevronRight,
  FiFileText,
  FiHome,
  FiKanban,
  FiMail,
  FiMessageCircle,
  FiRefreshCw,
  FiSmartphone,
  FiSparkles,
  FiUsers,
} from "@/shared/components/icons";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import { SegmentedControl } from "@/shared/components/ui/SegmentedControl";
import { Panel } from "@/shared/components/ui/Panel";
import { formatCents } from "@/shared/utils/money";
import { useHome } from "../hooks/useHome";
import { MessageChart } from "../components/MessageChart";
import { MetricCard } from "../components/MetricCard";

const RowLink = chakra(Link);
const sum = (values: number[]) => values.reduce((total, n) => total + n, 0);

export function HomePage() {
  const { t, i18n } = useTranslation("home");
  const navigate = useNavigate();
  const [range, setRange] = useState("7");
  const {
    account,
    overview,
    unread,
    pending,
    error,
    refresh,
    waitingForCounts,
  } = useHome();
  const { data, isFetching } = overview;
  const { contacts, email, pipeline, devices, approvedTemplates, messages } =
    data ?? {};
  const days = Number(range);
  const won = pipeline?.won.slice(-days) ?? [];
  const emails = email?.slice(-days) ?? [];
  const sent = sum(emails.map((d) => d.sent));
  const delivered = sum(emails.map((d) => d.delivered));
  const opened = sum(emails.map((d) => d.opened));
  const count = new Intl.NumberFormat(i18n.language);
  const rate = new Intl.NumberFormat(i18n.language, {
    style: "percent",
    maximumFractionDigits: 1,
  });
  const metrics = [contacts, pipeline, email].filter(Boolean).length;
  const rows = [
    {
      icon: FiMessageCircle,
      label: t("unread"),
      value: unread,
      to: ROUTE_PATHS.inbox,
    },
    {
      icon: FiSparkles,
      label: t("pending"),
      value: pending,
      to: ROUTE_PATHS.aiActions,
    },
    {
      icon: FiKanban,
      label: t("open"),
      value: pipeline?.open,
      to: ROUTE_PATHS.pipelineBoard,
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
  const hasPeriod = metrics > 0 || !!messages;

  return (
    <>
      <PageHeader
        icon={FiHome}
        title={t("title")}
        description={account?.name}
        actions={
          <>
            {hasPeriod && (
              <SegmentedControl
                ariaLabel={t("period")}
                value={range}
                onChange={setRange}
                options={["7", "30"].map((value) => ({
                  value,
                  label: t("days", { count: Number(value) }),
                }))}
              />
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
        maxW="1200px"
        mx="auto"
        py={{ base: 0, md: 4, xl: 7 }}
        gap={{ base: 3, md: 5 }}
        data-cy="home"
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
        {(overview.isPending ||
          (data && !hasPeriod && !rows.length && waitingForCounts)) && (
          <>
            <Skeleton h="150px" borderRadius="2xl" />
            <Skeleton h="368px" borderRadius="2xl" />
          </>
        )}
        {data && (
          <>
            {metrics > 0 && (
              <Grid
                templateColumns={{
                  base: "1fr",
                  md: `repeat(${metrics}, minmax(0,1fr))`,
                }}
                gap={{ base: 3, md: 5 }}
              >
                {contacts && (
                  <MetricCard
                    to={ROUTE_PATHS.contacts}
                    label={t("newContacts")}
                    icon={FiUsers}
                    color="text.brand"
                    series={contacts.created.slice(-days)}
                    detail={t("base", { total: count.format(contacts.total) })}
                  />
                )}
                {pipeline && (
                  <MetricCard
                    to={ROUTE_PATHS.pipelineBoard}
                    label={t("won")}
                    icon={FiKanban}
                    color="status.success.fg"
                    series={won.map((d) => d.count)}
                    detail={
                      won.some((d) => d.valueCents !== null)
                        ? formatCents(sum(won.map((d) => d.valueCents ?? 0)))
                        : t("noValue")
                    }
                  />
                )}
                {email && (
                  <MetricCard
                    to={ROUTE_PATHS.emailMarketing}
                    label={t("sentEmail")}
                    icon={FiMail}
                    color="status.warning.fg"
                    series={emails.map((d) => d.sent)}
                    detail={
                      delivered
                        ? t("opens", { rate: rate.format(opened / delivered) })
                        : sent
                          ? t("noDeliveries")
                          : t("noEmail")
                    }
                  />
                )}
              </Grid>
            )}
            {(messages || rows.length > 0) && (
              <Grid
                templateColumns={{
                  base: "minmax(0,1fr)",
                  lg:
                    messages && rows.length
                      ? "minmax(0, 1.95fr) minmax(320px, 1fr)"
                      : "minmax(0,1fr)",
                }}
                gap={{ base: 3, md: 5 }}
              >
                {messages && (
                  <MessageChart
                    key={range}
                    days={data.days.slice(-days)}
                    messages={messages.slice(-days)}
                  />
                )}
                {rows.length > 0 && (
                  <Panel
                    px={{ base: 4, md: 6 }}
                    py={{ base: 4, md: 5 }}
                    alignSelf={rows.length < 4 ? "start" : "stretch"}
                  >
                    <Text
                      as="h2"
                      fontSize="md"
                      fontWeight="semibold"
                      color="text.primary"
                      mb="3"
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
                        flex={1}
                        minH="60px"
                        color="text.secondary"
                        fontSize="sm"
                        borderTopWidth="1px"
                        borderColor="border.subtle"
                        _hover={{ color: "text.brand" }}
                        focusRing="inside"
                      >
                        <Icon boxSize="4" color="text.muted">
                          <Glyph />
                        </Icon>
                        <Box flex={1}>{label}</Box>
                        <Text
                          color="text.primary"
                          fontSize="md"
                          fontWeight="semibold"
                        >
                          {typeof value === "number"
                            ? count.format(value)
                            : value}
                        </Text>
                        <Icon boxSize="4" color="text.muted">
                          <FiChevronRight />
                        </Icon>
                      </RowLink>
                    ))}
                  </Panel>
                )}
              </Grid>
            )}
            {!hasPeriod && rows.length === 0 && !waitingForCounts && !error && (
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
