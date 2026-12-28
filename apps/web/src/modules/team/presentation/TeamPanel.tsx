import { useDebounce } from "@/shared/hooks/useDebounce";
import { PanelToolbar } from "@/shared/components/ui/PanelToolbar";
import {
  EmptyState,
  SearchEmptyState,
} from "@/shared/components/ui/EmptyState";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import { SettingsHeader } from "@/shared/components/ui/SettingsHeader";
import { Panel } from "@/shared/components/ui/Panel";
import { LoadingIndicator } from "@/shared/components/ui/LoadingIndicator";
import { useState } from "react";
import { Box, Button, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { effectiveFeatures, type AccountSeatDTO } from "@pingo/shared-types";
import {
  ActionMenu,
  type ActionMenuItem,
} from "@/shared/components/ui/ActionMenu";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import {
  DataTable,
  type DataTableColumn,
} from "@/shared/components/ui/DataTable";
import { FiPlus, FiUsers } from "@/shared/components/icons";
import { StatusBadge } from "@/shared/components/ui/StatusBadge";
import { LoadMoreFooter } from "@/shared/components/ui/LoadMoreFooter";
import { retryDeadline } from "@/core/errors/AppError";
import { useTeam } from "../application/useTeam";
import type { Team } from "../domain/team";
import { TeamAccessModal } from "./TeamAccessModal";

export function TeamPanel({ account }: { account: AccountSeatDTO }) {
  const { t } = useTranslation("settings");
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search.trim(), 300);
  const term = search.trim() ? debounced : "";
  const { data, list, action } = useTeam(account, term);
  const [editor, setEditor] = useState<"invite" | Team["members"][number]>();
  const [pending, setPending] = useState<{
    id: string;
    action: "REMOVE" | "TRANSFER";
    email: string;
  }>();
  const member = editor === "invite" ? undefined : editor;
  const rows = [...(data?.members ?? []), ...(data?.invitations ?? [])].map(
    (row) => ({
      row,
      email: "user" in row ? row.user.email : row.email,
      owner: "user" in row && row.is_owner,
      features: effectiveFeatures({
        account: account.features,
        role: row.role,
        membership: row.features.map((f) => f.key),
      }),
    }),
  );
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
        disabled={action.isPending}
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
      <Panel>
        <PanelToolbar
          maxLength={200}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={t("team.search")}
        />
        {!data ? (
          <Box p="5">
            {list.isError ? (
              <RetryNotice
                title={t("team.loadError")}
                description={t("team.retryHint")}
                retryLabel={t("team.retry")}
                onRetry={() => void list.refetch()}
              />
            ) : (
              <LoadingIndicator />
            )}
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
        {list.hasNextPage && (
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
