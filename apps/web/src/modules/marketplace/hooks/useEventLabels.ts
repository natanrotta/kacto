import { useCallback } from "react";
import type { AgentEventType } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";

/** The events as the rest of the app calls them, in one line. */
export function useEventLabels() {
  const { t } = useTranslation("webhooks");
  return useCallback(
    (types: AgentEventType[]) =>
      types.map((type) => t(`events.${type}`)).join(", "),
    [t],
  );
}
