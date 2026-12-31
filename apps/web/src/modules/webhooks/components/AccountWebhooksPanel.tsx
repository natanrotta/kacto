import { useLoadingPhase } from "@/design-system/motion";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { EventOperationsPanel } from "@/modules/webhooks/components/EventOperationsPanel";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";

import { Box, Button, Icon, Skeleton, Stack } from "@chakra-ui/react";

import { Link as RouterLink } from "react-router-dom";
import { MAX_ACCOUNT_WEBHOOKS } from "@kacto/shared-types";

import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import {
  FiActivity,
  FiBookOpen,
  FiPlus,
  FiWebhook,
} from "@/design-system/foundations/icons";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import {
  EmptyState,
  SearchEmptyState,
} from "@/design-system/feedback/EmptyState";
import { Panel } from "@/design-system/layout/Panel";

import { AccountWebhookModal } from "@/modules/webhooks/components/AccountWebhookModal";
import { AccountWebhookRow } from "@/modules/webhooks/components/AccountWebhookRow";
import { FailedDeliveriesModal } from "@/modules/webhooks/components/FailedDeliveriesModal";
import { useAccountWebhooksPanelController } from "@/modules/webhooks/hooks/useAccountWebhooksPanelController";

/** Configurações › Webhooks: the URLs that hear what happens in the account. */
export function AccountWebhooksPanel(props: { account?: string }) {
  const {
    account,
    t,
    showSuccess,
    query,
    hasAgents,
    deleteWebhook,
    editing,
    setEditing,
    deleting,
    setDeleting,
    failedId,
    setFailedId,
    showFailed,
    view,
    setView,
    search,
    setSearch,
    webhooks,
    term,
    results,
  } = useAccountWebhooksPanelController(props);
  const phase = useLoadingPhase(
    view !== "monitor" && query.isPending,
    "webhooks",
  );

  const switcher = (
    <SegmentedControl
      ariaLabel={t("panel.view")}
      options={[
        { value: "destinations", label: t("panel.title"), icon: <FiWebhook /> },
        { value: "monitor", label: t("ops.title"), icon: <FiActivity /> },
      ]}
      value={view}
      onChange={setView}
    />
  );
  // From the list, so what a resend changes shows in the open modal.
  const withFailed = webhooks.find(({ id }) => id === failedId);
  const isFull = webhooks.length >= MAX_ACCOUNT_WEBHOOKS;

  const confirmDelete = () => {
    if (!deleting) return;
    deleteWebhook.mutate(deleting.id, {
      onSuccess: () => showSuccess(t("delete.done")),
      onSettled: () => setDeleting(null),
    });
  };

  return (
    <>
      <SettingsHeader section="webhooks">
        {hasAgents && (
          <Button asChild size="sm" variant="outline">
            <RouterLink to={`${ROUTE_PATHS.aiActions}?tab=agents`}>
              {t("panel.agents")}
            </RouterLink>
          </Button>
        )}
        <Button asChild size="sm" variant="outline">
          <RouterLink to={`${ROUTE_PATHS.apiReference}?surface=events`}>
            <Icon boxSize="3.5" aria-hidden>
              <FiBookOpen />
            </Icon>
            {t("panel.catalogue")}
          </RouterLink>
        </Button>

        <Button size="sm" disabled={isFull} onClick={() => setEditing("new")}>
          <Icon boxSize="3.5" aria-hidden>
            <FiPlus />
          </Icon>
          {t("panel.new")}
        </Button>
      </SettingsHeader>
      <Panel data-cy="account-webhooks">
        {view === "monitor" ? (
          <EventOperationsPanel account={account} switcher={switcher} />
        ) : (
          <>
            <PanelToolbar
              layout={switcher}
              searchPlaceholder={t("panel.search")}
              searchValue={search}
              onSearchChange={setSearch}
            />
            {isFull && (
              <Box px="4" py="3" fontSize="sm" color="text.muted">
                {t("panel.full", { max: MAX_ACCOUNT_WEBHOOKS })}
              </Box>
            )}
            {phase !== "ready" ? (
              <DelayedSkeleton phase={phase}>
                <Stack
                  gap="3"
                  p="4"
                  aria-hidden
                  data-cy="account-webhooks-skeleton"
                >
                  <Skeleton h="12" />
                  <Skeleton h="12" />
                  <Skeleton h="12" />
                  <Skeleton h="12" />
                </Stack>
              </DelayedSkeleton>
            ) : query.isError ? (
              <Box p="4">
                <RetryNotice
                  title={t("loadError.title")}
                  description={t("loadError.description")}
                  retryLabel={t("loadError.retry")}
                  onRetry={() => void query.refetch()}
                />
              </Box>
            ) : !results.length && term ? (
              <SearchEmptyState
                title={t("panel.noResults")}
                onClear={() => setSearch("")}
              />
            ) : webhooks.length === 0 ? (
              <EmptyState
                icon={FiWebhook}
                title={t("empty.title")}
                description={t("empty.description")}
              />
            ) : (
              <Box as="ul" listStyleType="none">
                {results.map((webhook) => (
                  <AccountWebhookRow
                    key={webhook.id}
                    webhook={webhook}
                    onEdit={setEditing}
                    onDelete={setDeleting}
                    onShowFailed={showFailed}
                  />
                ))}
              </Box>
            )}
          </>
        )}
      </Panel>
      {editing ? (
        <AccountWebhookModal
          webhook={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {withFailed ? (
        <FailedDeliveriesModal
          webhook={withFailed}
          onClose={() => setFailedId(null)}
        />
      ) : null}
      <ConfirmDialog
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title={t("delete.title")}
        description={t("delete.description", { url: deleting?.url ?? "" })}
        confirmLabel={t("row.delete")}
        isLoading={deleteWebhook.isPending}
        isDanger
      />
    </>
  );
}
