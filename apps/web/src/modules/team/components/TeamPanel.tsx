import { useLoadingPhase, refreshFeedback } from "@/design-system/motion";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import {
  EmptyState,
  SearchEmptyState,
} from "@/design-system/feedback/EmptyState";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { Panel } from "@/design-system/layout/Panel";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";

import { Box, Button, Text } from "@chakra-ui/react";

import { type AccountSeatDTO } from "@kacto/shared-types";
import {
  ActionMenu,
  type ActionMenuItem,
} from "@/design-system/actions/ActionMenu";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import {
  DataTable,
  type DataTableColumn,
} from "@/design-system/data/DataTable";
import { FiPlus, FiUsers } from "@/design-system/foundations/icons";
import { StatusBadge } from "@/design-system/data/StatusBadge";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { retryDeadline } from "@/core/errors/AppError";

import { TeamAccessModal } from "@/modules/team/components/TeamAccessModal";
import { useTeamPanelController } from "@/modules/team/hooks/useTeamPanelController";

export function TeamPanel(props: { account: AccountSeatDTO }) {
  const {
    account,
    t,
    search,
    setSearch,
    term,
    data,
    list,
    action,
    editor,
    setEditor,
    pending,
    setPending,
    member,
    rows,
  } = useTeamPanelController(props);
  const phase = useLoadingPhase(list.isPending, "team");

  type Row = (typeof rows)[number];
  function menu({ row, email, owner, features }: Row) {
    if (owner || (!account.owner && row.role !== "USER")) return null;
    const items: ActionMenuItem[] = [];
    if ("user" in row) {
      items.push({ label: t("team.edit"), onClick: () => setEditor(row) });
      if (account.owner)
        items.push({
          label: t("team.transfer"),
          onClick: () => setPending({ id: row.id, email, action: "TRANSFER" }),
        });
      items.push({
        label: t("team.remove"),
        isDanger: true,
        onClick: () => setPending({ id: row.id, email, action: "REMOVE" }),
      });
    } else {
      items.push(
        {
          label: t("team.resend"),
          onClick: () =>
            action.mutate({
              email,
              role: row.role,
              features: row.role === "ADMIN" ? [] : features,
            }),
        },
        {
          label: t("team.revoke"),
          isDanger: true,
          onClick: () => action.mutate(row.id),
        },
      );
    }
    return (
      <ActionMenu
        disabled={action.isPending || list.isPlaceholderData}
        triggerLabel={t("team.actions") + " · " + email}
        items={items}
      />
    );
  }

  const columns: DataTableColumn<Row>[] = [
    {
      key: "name",
      header: t("profile.name") + " / " + t("profile.email"),
      width: "minmax(155px, 2fr)",
      render: ({ row, email }) => (
        <Box py="3" overflowWrap="anywhere">
          {"user" in row ? (
            <Text fontWeight="medium">{row.user.name}</Text>
          ) : (
            <StatusBadge status="warning" label={t("team.pending")} />
          )}
          <Text color="text.muted" fontSize="xs">
            {email}
          </Text>
        </Box>
      ),
    },
    {
      key: "role",
      header: t("team.role"),
      width: "140px",
      render: ({ row, owner }) => (
        <StatusBadge
          hideDot
          status={owner ? "info" : "neutral"}
          label={t(owner ? "team.owner" : `team.${row.role}`)}
        />
      ),
    },
    {
      key: "modules",
      header: t("team.modules"),
      width: "100px",
      render: ({ row, features }) =>
        row.role === "ADMIN" ? t("team.all") : features.length,
    },
    {
      key: "actions",
      header: t("team.actions"),
      align: "end",
      width: "84px",
      render: menu,
    },
  ];
  const decision = t(
    pending?.action === "TRANSFER" ? "team.transfer" : "team.remove",
  );
  return (
    <>
      <SettingsHeader section="team">
        <Button
          size="sm"
          disabled={action.isPending}
          onClick={() => setEditor("invite")}
        >
          <FiPlus />
          {t("team.invite")}
        </Button>
      </SettingsHeader>
      <Panel {...refreshFeedback(list.isPlaceholderData)}>
        <PanelToolbar
          maxLength={200}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={t("team.search")}
        />
        {phase !== "ready" ? (
          <TableSkeleton phase={phase} columns={4} hasAvatar={false} />
        ) : !data ? (
          <Box p="5">
            <RetryNotice
              title={t("team.loadError")}
              description={t("team.retryHint")}
              retryLabel={t("team.retry")}
              onRetry={() => void list.refetch()}
            />
          </Box>
        ) : (
          <DataTable
            ariaLabel={t("team.people")}
            columns={columns}
            rows={rows}
            getRowId={({ row }) => row.id}
            minWidth="580px"
            virtualize={false}
            empty={
              term ? (
                <SearchEmptyState
                  title={t("team.noResults")}
                  onClear={() => setSearch("")}
                />
              ) : (
                <EmptyState
                  icon={FiUsers}
                  title={t("team.empty")}
                  description={t("team.emptyHint")}
                />
              )
            }
          />
        )}
        <ConfirmDialog
          isOpen={!!pending}
          title={decision}
          description={pending?.email}
          confirmLabel={decision}
          isLoading={action.isPending}
          onClose={() => setPending(undefined)}
          onConfirm={() => {
            if (pending && !action.isPending) {
              action.mutate({ id: pending.id, action: pending.action });
              setPending(undefined);
            }
          }}
        />
        {phase === "ready" && list.hasNextPage && (
          <LoadMoreFooter
            failed={list.isFetchNextPageError}
            retryAt={retryDeadline(list)}
            isLoading={list.isFetching}
            onLoadMore={() => void list.fetchNextPage({ cancelRefetch: false })}
          />
        )}
      </Panel>
      {editor && (
        <TeamAccessModal
          account={account}
          member={member}
          busy={action.isPending}
          close={() => setEditor(undefined)}
          submit={({ email, role, features }) =>
            action.mutate(
              member
                ? { action: "UPDATE", id: member.id, role, features }
                : { email, role, features },
              { onSuccess: () => setEditor(undefined) },
            )
          }
        />
      )}
    </>
  );
}
