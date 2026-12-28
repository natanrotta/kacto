import { useCallback, useState } from "react";

import { useTranslation } from "react-i18next";

import { useFeature } from "@/core/access/FeatureContext";

import { useNotify } from "@/shared/hooks/useNotify";
import { useAccountWebhooksQuery } from "@/modules/webhooks/application/queries/useAccountWebhooks";
import { useDeleteAccountWebhookMutation } from "@/modules/webhooks/application/mutations/useAccountWebhooksMutations";
import type { AccountWebhook } from "@/modules/webhooks/domain/entities/AccountWebhook";

export function useAccountWebhooksPanelController({
  account = "",
}: {
  account?: string;
}) {
  const { t } = useTranslation("webhooks");
  const { showSuccess } = useNotify();
  const query = useAccountWebhooksQuery();
  const hasAgents = useFeature("AI_ACTIONS");
  const deleteWebhook = useDeleteAccountWebhookMutation();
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
  return {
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
  };
}
