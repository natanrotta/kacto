import { useLoadingPhase } from "@/design-system/motion";
import { useMemo } from "react";
import { Box, Button, Flex, Icon, Text } from "@chakra-ui/react";

import {
  FiClock,
  FiCopy,
  FiEdit2,
  FiPlus,
  FiPower,
  FiSearch,
  FiSettings,
  FiSparkles,
} from "@/design-system/foundations/icons";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { AppModal } from "@/design-system/overlays/AppModal";
import { RoutingEditor } from "@/modules/ai-actions/components/RoutingEditor";
import { ActionMenu } from "@/design-system/actions/ActionMenu";
import { AgentAvatar } from "@/entities/assignees/AgentAvatar";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import {
  DataTable,
  type DataTableColumn,
} from "@/design-system/data/DataTable";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { Notice } from "@/design-system/feedback/Notice";
import { Panel } from "@/design-system/layout/Panel";
import { StatusBadge } from "@/design-system/data/StatusBadge";

import { agentMcpUrl } from "@/modules/ai-actions/utils/agentMcpUrl";
import type { Agent } from "@/modules/ai-actions/domain/entities/Agent";
import { AgentModal } from "@/modules/ai-actions/components/AgentModal";

import { policySummary } from "@/modules/ai-actions/utils/agentForm";
import { useAgentsTabController } from "@/modules/ai-actions/hooks/useAgentsTabController";
import type { AgentsTabProps } from "@/modules/ai-actions/hooks/useAgentsTabController";

/**
 * "Agentes": who acts by the MCP, whether each one is on, how much of what
 * it does waits for a person and what it did so far. A line opens the agent.
 */
export function AgentsTab(props: AgentsTabProps) {
  const {
    onViewHistory,
    t,
    showSuccess,
    showError,
    agentsQuery,
    updateAgent,
    settingsOpen,
    setSettingsOpen,
    search,
    setSearch,
    editing,
    setEditing,
    turningOff,
    setTurningOff,
    agents,
    rows,
  } = useAgentsTabController(props);
  const phase = useLoadingPhase(agentsQuery.isPending, "primary");

  const columns = useMemo<DataTableColumn<Agent>[]>(
    () => [
      {
        key: "agent",
        header: t("agents.columns.agent"),
        width: "minmax(0, 2fr)",
        render: (agent) => (
          <Flex align="center" gap="3" minW={0}>
            <AgentAvatar color={agent.color} size={32} />
            <Box minW={0}>
              <Text fontSize="sm" fontWeight="semibold" truncate>
                {agent.name}
              </Text>
              <Text fontSize="xs" color="text.muted" truncate>
                {t(`agents.source.${agent.source}`)} ·{" "}
                <Text as="span" textStyle="mono" fontSize="xs">
                  {agent.key}
                </Text>
              </Text>
            </Box>
          </Flex>
        ),
      },
      {
        key: "status",
        header: t("agents.columns.status"),
        width: "120px",
        render: ({ active, queuePaused }) =>
          active && queuePaused ? (
            <StatusBadge
              status={queuePaused.reason === "manual" ? "neutral" : "error"}
              label={t("agents.queuePaused")}
            />
          ) : (
            <StatusBadge
              status={active ? "success" : "neutral"}
              label={t(active ? "agents.on" : "agents.off")}
            />
          ),
      },
      {
        key: "policy",
        header: t("agents.columns.policy"),
        width: "minmax(0, 1.2fr)",
        render: (agent) => {
          const { approval, blocked } = policySummary(agent.policy);
          const parts = [
            approval > 0
              ? t("agents.policy.approval", { count: approval })
              : t("agents.policy.allDirect"),
            ...(blocked > 0
              ? [t("agents.policy.blocked", { count: blocked })]
              : []),
          ];
          return (
            <Text fontSize="sm" color="text.secondary" truncate>
              {parts.join(" · ")}
            </Text>
          );
        },
      },
      ...(["actions", "pending", "attending"] as const).map(
        (stat): DataTableColumn<Agent> => ({
          key: stat,
          header: t(`agents.columns.${stat}`),
          width: "92px",
          align: "end",
          render: (agent) => (
            <Text
              fontSize="sm"
              textStyle="numeric"
              color={agent.stats[stat] > 0 ? "text.primary" : "text.muted"}
            >
              {agent.stats[stat]}
            </Text>
          ),
        }),
      ),
    ],
    [t],
  );

  const copyUrl = async (agent: Agent) => {
    try {
      await navigator.clipboard.writeText(agentMcpUrl(agent.key));
      showSuccess(t("agents.urlCopied"));
    } catch (error) {
      showError(error, t("agents.urlCopyFailed"));
    }
  };

  const setPower = (agent: Agent) =>
    updateAgent.mutate(
      { id: agent.id, input: { active: !agent.active } },
      {
        onSuccess: () => {
          setTurningOff(null);
          showSuccess(
            t(agent.active ? "agents.turnedOff" : "agents.turnedOn", {
              name: agent.name,
            }),
          );
        },
      },
    );

  // Turning it off cancels what it asked for: said before it happens.
  const togglePower = (agent: Agent) =>
    agent.active && agent.stats.pending > 0
      ? setTurningOff(agent)
      : setPower(agent);

  return (
    <Flex direction="column" gap="3" data-cy="agents-tab">
      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={t("agents.search")}
        searchLabel={t("agents.search")}
        trailing={
          <>
            <Button
              variant="ghost"
              aria-label={t("op.title")}
              onClick={() => setSettingsOpen(true)}
            >
              <Icon boxSize={4}>
                <FiSettings />
              </Icon>
              <Box as="span" hideBelow="md">
                {t("op.title")}
              </Box>
            </Button>
            <Button onClick={() => setEditing(null)}>
              <Icon boxSize={3.5}>
                <FiPlus />
              </Icon>
              {t("agents.new")}
            </Button>
          </>
        }
      />
      <Panel>
        {phase !== "ready" ? (
          <TableSkeleton phase={phase} columns={5} />
        ) : agentsQuery.isError ? (
          <Flex p="4">
            <Notice tone="error" title={t("agents.error.title")}>
              {t("agents.error.description")}
            </Notice>
          </Flex>
        ) : agents.length === 0 ? (
          <EmptyState
            icon={FiSparkles}
            title={t("agents.empty.title")}
            description={t("agents.empty.description")}
            actionLabel={t("agents.new")}
            onAction={() => setEditing(null)}
          />
        ) : (
          <DataTable
            ariaLabel={t("agents.title")}
            columns={columns}
            rows={rows}
            getRowId={(agent) => agent.id}
            onRowClick={setEditing}
            rowHeight="60px"
            minWidth="900px"
            empty={
              <EmptyState
                icon={FiSearch}
                title={t("agents.noMatch")}
                description={t("agents.noMatchDescription")}
                size="sm"
              />
            }
            renderRowActions={(agent) => (
              <ActionMenu
                triggerLabel={t("agents.actionsOf", { name: agent.name })}
                items={[
                  {
                    label: t("agents.edit"),
                    icon: FiEdit2,
                    onClick: () => setEditing(agent),
                  },
                  {
                    label: t("agents.viewHistory"),
                    icon: FiClock,
                    onClick: () => onViewHistory(agent),
                  },
                  {
                    label: t("agents.copyUrl"),
                    icon: FiCopy,
                    onClick: () => void copyUrl(agent),
                  },
                  {
                    label: t(agent.active ? "agents.turnOff" : "agents.turnOn"),
                    icon: FiPower,
                    onClick: () => togglePower(agent),
                    isDanger: agent.active,
                  },
                ]}
              />
            )}
            footer={
              <Text fontSize="xs" color="text.muted" px="4" py="3">
                {t("agents.autoCreated")}
              </Text>
            }
          />
        )}
      </Panel>

      {settingsOpen && (
        <AppModal
          title={t("op.title")}
          isOpen
          onClose={() => setSettingsOpen(false)}
          hideFooter
          size="lg"
        >
          <RoutingEditor />
        </AppModal>
      )}
      <AgentModal
        isOpen={editing !== undefined}
        onClose={() => setEditing(undefined)}
        agent={editing ?? null}
      />
      <ConfirmDialog
        isOpen={turningOff !== null}
        onClose={() => setTurningOff(null)}
        onConfirm={() => turningOff && setPower(turningOff)}
        isLoading={updateAgent.isPending}
        title={t("agents.turnOffConfirm.title", {
          name: turningOff?.name ?? "",
        })}
        description={t("agents.turnOffConfirm.description")}
        confirmLabel={t("agents.turnOff")}
      />
    </Flex>
  );
}
