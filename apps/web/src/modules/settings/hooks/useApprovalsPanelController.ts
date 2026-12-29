import { useState } from "react";

import { useTranslation } from "react-i18next";

import { useAiNoticeSettingsQuery } from "@/modules/ai-actions";

export function useApprovalsPanelController() {
  const { t } = useTranslation("settings");
  const query = useAiNoticeSettingsQuery();
  const settings = query.data;

  const [editing, setEditing] = useState(false);
  const connected = settings?.notifier?.status === "CONNECTED";
  return { t, query, settings, editing, setEditing, connected };
}
