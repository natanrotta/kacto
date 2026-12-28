import { PanelToolbar } from "@/shared/components/ui/PanelToolbar";
import { SegmentedControl } from "@/shared/components/ui/SegmentedControl";
import { SettingsHeader } from "@/shared/components/ui/SettingsHeader";
import { EventOperationsPanel } from "./EventOperationsPanel";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import { useCallback, useState } from "react";
import { Box, Button, Icon, Skeleton, Stack } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router-dom";
import { MAX_ACCOUNT_WEBHOOKS } from "@pingo/shared-types";
import { useFeature } from "@/core/access/FeatureContext";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import {
  FiActivity,
  FiBookOpen,
  FiPlus,
  FiWebhook,
} from "@/shared/components/icons";
import { DelayedSkeleton } from "@/shared/components/skeletons/DelayedSkeleton";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import {
  EmptyState,
  SearchEmptyState,
} from "@/shared/components/ui/EmptyState";
import { Panel } from "@/shared/components/ui/Panel";
import { useNotify } from "@/shared/hooks/useNotify";
import {
  useAccountWebhooks,
  useDeleteAccountWebhook,
} from "@/modules/webhooks/application/query/useAccountWebhooks";
import type { AccountWebhook } from "@/modules/webhooks/domain/entities/AccountWebhook";
import { AccountWebhookModal } from "@/modules/webhooks/presentation/components/AccountWebhookModal";
import { AccountWebhookRow } from "@/modules/webhooks/presentation/components/AccountWebhookRow";
import { FailedDeliveriesModal } from "@/modules/webhooks/presentation/components/FailedDeliveriesModal";

/** Configurações › Webhooks: the URLs that hear what happens in the account. */
export function AccountWebhooksPanel({ account = "" }: { account?: string }) {
  const { t } = useTranslation("webhooks");
  const { showSuccess } = useNotify();
  const query = useAccountWebhooks();
  const hasAgents = useFeature("AI_ACTIONS");
  const deleteWebhook = useDeleteAccountWebhook();
  // The form: `null` closed, `"new"`, or the webhook it edits.
  const [editing, setEditing] = useState<AccountWebhook | "new" | null>(null);
  const [deleting, setDeleting] = useState<AccountWebhook | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const showFailed = useCallback(
    ({ id }: AccountWebhook) => setFailedId(id),
    [],
  );

  const [view, setView] = useState<"destinations" | "monitor">("destinations");
  const [search, setSearch] = useState("");
  const webhooks = query.data ?? [];
  const term = search.trim().toLowerCase();
  const results = webhooks.filter(({ url }) =>
    url.toLowerCase().includes(term),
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
            {query.isPending ? (
              <DelayedSkeleton>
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
