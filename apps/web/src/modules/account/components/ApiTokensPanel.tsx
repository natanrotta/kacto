import { useLoadingPhase } from "@/design-system/motion";
import { useMemo } from "react";
import { Button, Flex, Text } from "@chakra-ui/react";

import { FiKey } from "@/design-system/foundations/icons";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { AgentAvatar } from "@/entities/assignees/AgentAvatar";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import {
  DataTable,
  type DataTableColumn,
} from "@/design-system/data/DataTable";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { Notice } from "@/design-system/feedback/Notice";
import { Panel } from "@/design-system/layout/Panel";
import { StatusBadge } from "@/design-system/data/StatusBadge";
import { ToneTile } from "@/design-system/layout/ToneTile";

import { formatDateTime, formatShortDate } from "@/shared/utils/date/date";
import type { ApiToken } from "@/modules/account/domain/entities/ApiToken";

import { useApiTokensPanelController } from "@/modules/account/hooks/useApiTokensPanelController";
import type { AgentRef } from "@/modules/account/hooks/useApiTokensPanelController";
import type { ApiTokensPanelProps } from "@/modules/account/hooks/useApiTokensPanelController";

/**
 * "Tokens de acesso": each token with the agents it connects as and whether
 * it is used, and a revoke that asks first and works at once.
 */
export function ApiTokensPanel(props: ApiTokensPanelProps) {
  const {
    agents,
    t,
    tokensQuery,
    revokeToken,
    revoking,
    setRevoking,
    closeRevoke,
    confirmRevoke,
  } = useApiTokensPanelController(props);
  const phase = useLoadingPhase(tokensQuery.isPending, props.section);

  const columns = useMemo<DataTableColumn<ApiToken>[]>(() => {
    const agentsOf = (token: ApiToken): AgentRef[] =>
      agents.filter(({ id }) => token.agentIds.includes(id));
    return [
      {
        key: "name",
        header: t("apiToken.columns.name"),
        width: "minmax(0, 1.5fr)",
        render: (token) => (
          <Flex direction="column" gap="1" minW={0} py="3">
            <Text fontSize="sm" fontWeight="semibold" truncate>
              {token.name}
            </Text>
            <Text textStyle="mono" fontSize="xs" color="text.secondary">
              {token.prefix}
            </Text>
          </Flex>
        ),
      },
      {
        key: "agents",
        header: t("apiToken.columns.agents"),
        render: (token) => {
          if (token.agentAccess === "all") {
            return (
              <Text fontSize="sm" color="text.secondary">
                {t("apiToken.allAgents")}
              </Text>
            );
          }
          const chosen = agentsOf(token);
          if (chosen.length === 0) {
            return (
              <Text fontSize="sm" color="text.muted">
                {t("apiToken.noAgents")}
              </Text>
            );
          }
          return (
            <Flex align="center" gap="2" minW={0} color="text.secondary">
              <Flex flexShrink={0}>
                {chosen.slice(0, 3).map((agent, index) => (
                  <Flex key={agent.id} ms={index === 0 ? 0 : "-1.5"}>
                    <AgentAvatar color={agent.color} size={20} />
                  </Flex>
                ))}
              </Flex>
              <Text fontSize="sm" truncate>
                {chosen.length === 1
                  ? chosen[0]?.name
                  : t("apiToken.agentsCount", { count: chosen.length })}
              </Text>
            </Flex>
          );
        },
      },
      {
        key: "usage",
        header: t("apiToken.columns.usage"),
        render: (token) => (
          <Flex direction="column" gap="0.5" align="flex-start">
            <StatusBadge
              status={token.lastUsedAt ? "success" : "neutral"}
              label={t(token.lastUsedAt ? "apiToken.inUse" : "apiToken.unused")}
            />
            <Text fontSize="xs" color="text.muted">
              {t("apiToken.createdAt", {
                date: formatShortDate(token.createdAt),
              })}
              {token.lastUsedAt
                ? ` · ${t("apiToken.lastUsedAt", {
                    date: formatDateTime(token.lastUsedAt),
                  })}`
                : ""}
            </Text>
          </Flex>
        ),
      },
      {
        key: "actions",
        header: (
          <Text as="span" srOnly>
            {t("apiToken.columns.actions")}
          </Text>
        ),
        // Fixed: the header cell is empty, so `auto` would size it apart from the rows.
        width: "96px",
        align: "end",
        render: (token) => (
          <Button
            size="xs"
            variant={"dangerOutline" as "outline"}
            aria-label={t("apiToken.revokeLabel", { name: token.name })}
            onClick={() => setRevoking(token)}
          >
            {t("apiToken.revoke")}
          </Button>
        ),
      },
    ];
  }, [agents, t, setRevoking]);

  const tokens = tokensQuery.data ?? [];

  return (
    <Panel
      data-cy="api-tokens-panel"
      flexShrink={0}
      title={t("apiToken.title")}
      description={t("apiToken.description")}
      icon={<ToneTile icon={FiKey} tone="info" />}
    >
      {phase !== "ready" ? (
        <TableSkeleton phase={phase} columns={3} hasAvatar={false} />
      ) : tokensQuery.isError && !tokensQuery.data ? (
        <Flex p="4">
          <Notice tone="error" title={t("apiToken.error.title")}>
            {t("apiToken.error.description")}
          </Notice>
        </Flex>
      ) : tokens.length === 0 ? (
        <EmptyState
          size="sm"
          icon={FiKey}
          title={t("apiToken.empty.title")}
          description={t("apiToken.empty.description")}
        />
      ) : (
        <DataTable
          ariaLabel={t("apiToken.title")}
          columns={columns}
          rows={tokens}
          getRowId={(token) => token.id}
          rowHeight="64px"
          minWidth="640px"
        />
      )}

      {phase === "ready" && tokensQuery.hasNextPage && (
        <Button
          data-cy="api-tokens-more"
          variant="ghost"
          size="sm"
          loading={tokensQuery.isFetchingNextPage}
          onClick={() => void tokensQuery.fetchNextPage()}
        >
          {tokensQuery.isFetchNextPageError
            ? t("common:actions.retry")
            : t("common:searchSelect.loadMore")}
        </Button>
      )}
      <ConfirmDialog
        isOpen={revoking !== null}
        onClose={closeRevoke}
        onConfirm={confirmRevoke}
        title={t("apiToken.revokeConfirm.title")}
        description={t("apiToken.revokeConfirm.description", {
          name: revoking?.name ?? "",
        })}
        confirmLabel={t("apiToken.revokeConfirm.confirm")}
        isLoading={revokeToken.isPending}
        isDanger
      />
    </Panel>
  );
}
