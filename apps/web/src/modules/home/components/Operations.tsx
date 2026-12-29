import { memo } from "react";
import { Box, chakra, Flex, Grid, Icon, Text } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { HomeAgentDTO, HomeOverviewDTO } from "@pingo/shared-types";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { agentPath, AiActionWhen } from "@/modules/ai-actions";
import {
  FiBot,
  FiCalendar,
  FiCheckCircle,
  FiChevronRight,
} from "@/design-system/foundations/icons";
import { AgentAvatar } from "@/entities/assignees/AgentAvatar";
import { CountBadge } from "@/design-system/data/CountBadge";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { Panel } from "@/design-system/layout/Panel";
import { StatusBadge } from "@/design-system/data/StatusBadge";
import { formatDateTime, formatTime } from "@/shared/utils/date/date";
import { Sparkline } from "./MetricCard";
import { PanelLink } from "./PanelLink";

const Row = chakra(Link, {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "2.5",
    minH: "68px",
    px: "5",
    py: "2",
    fontSize: "sm",
    color: "text.primary",
    lineHeight: "1.55",
    _notLast: { borderBottomWidth: "1px", borderColor: "border.subtle" },
    _hover: { bg: "bg.hover" },
    focusRing: "inside",
  },
});

type AI = NonNullable<HomeOverviewDTO["ai"]>;
type Campaigns = NonNullable<HomeOverviewDTO["campaigns"]>;

export function Operations({
  ai,
  agentId,
  pending,
  days,
  admin,
}: {
  ai: AI;
  agentId?: string;
  pending?: number;
  days: number;
  admin: boolean;
}) {
  const agents = ai.agents.filter((a) => !agentId || a.id === agentId);
  return (
    <Grid
      gap={{ base: 4, md: 5, xl: 6 }}
      templateColumns={{
        base: "minmax(0,1fr)",
        lg: "repeat(2,minmax(0,1fr))",
      }}
      fontVariantNumeric="tabular-nums"
    >
      <Agents agents={agents} admin={admin} days={days} />
      <PendingActions
        actions={ai.pending}
        count={agentId ? agents[0]?.pending : pending}
      />
    </Grid>
  );
}

function Agents({
  agents,
  admin,
  days,
}: {
  agents: HomeAgentDTO[];
  admin: boolean;
  days: number;
}) {
  const { t, i18n } = useTranslation("home");
  const active = agents.filter((a) => a.active && !a.paused).length;
  const ordered = agents
    .map((agent) => ({
      agent,
      actions: agent.actions.slice(-days).reduce((sum, n) => sum + n, 0),
    }))
    .sort((a, b) => b.agent.pending - a.agent.pending || b.actions - a.actions);
  const label = t("aiActions:agents.title");
  return (
    <Panel
      title={label}
      actions={
        <>
          <Text fontSize="xs" color="text.muted">
            {t("agentsActive", { active, total: agents.length })}
          </Text>
          {admin && (
            <PanelLink
              to={`${ROUTE_PATHS.aiActions}?tab=agents`}
              label={label}
            />
          )}
        </>
      }
    >
      {ordered.length ? (
        <Box maxH="286px" overflowY="auto">
          {ordered.map(({ agent, actions }) => (
            <AgentRow
              key={agent.id}
              agent={agent}
              admin={admin}
              activity={[
                t("agentActions", {
                  count: actions,
                  total: actions.toLocaleString(i18n.language),
                }),
                t("agentPending", {
                  count: agent.pending,
                  total: agent.pending.toLocaleString(i18n.language),
                }),
              ].join(" · ")}
            />
          ))}
        </Box>
      ) : (
        <EmptyState
          icon={FiBot}
          size="xs"
          title={t("aiActions:agents.empty.title")}
        />
      )}
    </Panel>
  );
}

const AgentRow = memo(function AgentRow({
  agent,
  activity,
  admin,
}: {
  agent: HomeAgentDTO;
  activity: string;
  admin: boolean;
}) {
  const { t } = useTranslation("home");
  const paused = agent.active && agent.paused;
  const content = (
    <>
      <AgentAvatar color={agent.color} />
      <Box minW={0} flex="1">
        <Text lineClamp={2} fontWeight="medium" title={agent.name}>
          {agent.name}
        </Text>
        <Text fontSize="xs" color="text.muted">
          {activity}
        </Text>
      </Box>
      <StatusBadge
        status={paused ? "warning" : agent.active ? "success" : "neutral"}
        label={t(
          paused
            ? "aiActions:agents.queuePaused"
            : agent.active
              ? "aiActions:agents.on"
              : "aiActions:agents.off",
        )}
      />
    </>
  );
  return admin ? (
    <Row to={agentPath(agent.id)}>{content}</Row>
  ) : (
    <Flex
      px="4"
      py="2"
      minH="68px"
      gap="2.5"
      align="center"
      fontSize="sm"
      color="text.primary"
      _notLast={{ borderBottomWidth: "1px", borderColor: "border.subtle" }}
    >
      {content}
    </Flex>
  );
});

function PendingActions({
  actions,
  count,
}: {
  actions: AI["pending"];
  count?: number;
}) {
  const { t } = useTranslation("home");
  return (
    <Panel
      title={
        <Link to={ROUTE_PATHS.aiActions}>
          <Flex gap="2" align="center">
            {t("pending")} <CountBadge variant="subtle" count={count ?? 0} />
          </Flex>
        </Link>
      }
      actions={
        <PanelLink to={ROUTE_PATHS.aiActions} label={t("viewPending")} />
      }
    >
      {actions.length ? (
        actions.map((action) => (
          <Row
            key={action.id}
            to={`${ROUTE_PATHS.aiActions}?${new URLSearchParams({ action: action.id })}`}
          >
            <AgentAvatar color={action.agent.color} />
            <Box minW="0" flex="1">
              <Text fontWeight="medium" title={action.title} truncate>
                {action.title}
              </Text>
              <Flex align="center" fontSize="xs" color="text.muted" gap="1">
                <Text title={action.agent.name} lineClamp={2}>
                  {action.agent.name}
                </Text>
                <Box as="span" aria-hidden>
                  ·
                </Box>
                <AiActionWhen at={action.createdAt} color="text.muted" />
              </Flex>
            </Box>
            <StatusBadge
              hideDot
              status={action.status === "handoff_open" ? "info" : "warning"}
              label={t(
                action.status === "pending"
                  ? "aiActions:types.approval"
                  : `aiActions:statuses.${action.status}`,
              )}
            />
            <Icon boxSize="3.5" color="text.muted">
              <FiChevronRight />
            </Icon>
          </Row>
        ))
      ) : (
        <Flex flex="1" align="center">
          <EmptyState size="xs" icon={FiCheckCircle} title={t("noPending")} />
        </Flex>
      )}
    </Panel>
  );
}

export function CampaignList({
  campaigns = { total: 0, upcoming: [] },
  email = [],
}: {
  campaigns?: Campaigns;
  email?: HomeOverviewDTO["email"];
}) {
  const { t, i18n } = useTranslation("home");
  const sent = email.reduce((n, d) => n + d.sent, 0);
  const delivered = email.reduce((n, d) => n + d.delivered, 0);
  const opened = email.reduce((n, d) => n + d.opened, 0);
  const day = new Intl.DateTimeFormat(i18n.language, { day: "2-digit" });
  const month = new Intl.DateTimeFormat(i18n.language, { month: "short" });
  return (
    <Panel
      title={t("emailMarketing:campaigns.title")}
      actions={
        <PanelLink to={ROUTE_PATHS.emailMarketing} label={t("viewCampaigns")} />
      }
    >
      <Flex gap="3" align="center" px="5" py="4">
        <Box flex="1">
          <Text color="text.secondary" fontSize="sm">
            {t("sentEmail")}
          </Text>
          <Flex align="baseline" wrap="wrap" gap="3">
            <Text fontSize="2xl" color="text.primary" fontWeight="semibold">
              {sent.toLocaleString(i18n.language)}
            </Text>
            <Text color="text.muted" fontSize="sm">
              {delivered
                ? t("opens", {
                    rate: (opened / delivered).toLocaleString(i18n.language, {
                      style: "percent",
                      maximumFractionDigits: 1,
                    }),
                  })
                : sent
                  ? t("noDeliveries")
                  : t("noEmail")}
            </Text>
          </Flex>
        </Box>
        {sent > 0 && email.length > 1 && (
          <Sparkline
            values={email.map((d) => d.sent)}
            color="status.warning.fg"
          />
        )}
      </Flex>
      <Flex
        align="center"
        gap="2"
        px="5"
        py="2"
        borderTopWidth="1px"
        borderColor="border.subtle"
      >
        <Text as="h3" color="text.secondary" fontSize="sm" fontWeight="medium">
          {t("upcoming")}
        </Text>
        <CountBadge variant="subtle" count={campaigns.total} />
      </Flex>
      {campaigns.upcoming.length ? (
        campaigns.upcoming.map((campaign) => {
          const date = new Date(campaign.scheduledAt);
          return (
            <Row
              key={campaign.id}
              to={`${ROUTE_PATHS.emailMarketing}?${new URLSearchParams({ campanha: campaign.id })}`}
            >
              <Box
                textAlign="center"
                minW="9"
                lineHeight="1.1"
                color="text.muted"
                title={formatDateTime(campaign.scheduledAt)}
              >
                <Text fontSize="md" fontWeight="semibold">
                  {day.format(date)}
                </Text>
                <Text fontSize="2xs" textTransform="uppercase">
                  {month.format(date).replace(".", "")}
                </Text>
              </Box>
              <Box minW="0" flex="1">
                <Text truncate fontWeight="medium" title={campaign.name}>
                  {campaign.name}
                </Text>
                <Text fontSize="xs" color="text.muted">
                  {t("emailMarketing:campaigns.recipients", {
                    count: campaign.recipients,
                  })}
                </Text>
              </Box>
              <Text
                as="time"
                title={formatDateTime(campaign.scheduledAt)}
                color="text.secondary"
              >
                {formatTime(campaign.scheduledAt)}
              </Text>
              <Icon boxSize="3.5" color="text.muted">
                <FiChevronRight />
              </Icon>
            </Row>
          );
        })
      ) : (
        <Flex flex="1" align="center">
          <EmptyState size="xs" icon={FiCalendar} title={t("noScheduled")} />
        </Flex>
      )}
    </Panel>
  );
}
