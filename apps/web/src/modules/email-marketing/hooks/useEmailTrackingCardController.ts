import { useTranslation } from "react-i18next";

import { type StatusTone } from "@/design-system/data/StatusBadge";
import { useNotify } from "@/shared/hooks/useNotify";
import type { EmailTracking } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { useEmailTrackingQuery } from "@/modules/email-marketing/application/queries/useEmailConnection";
import { useEnableEmailTrackingMutation } from "@/modules/email-marketing/application/mutations/useEmailConnectionMutations";

export type TrackingState = "active" | "pending" | "inactive";

const stateOf = (tracking: EmailTracking): TrackingState =>
  tracking.active
    ? "active"
    : tracking.openTracking && tracking.clickTracking
      ? "pending"
      : "inactive";
export function useEmailTrackingCardController() {
  const { t } = useTranslation("emailMarketing");
  const { showSuccess, showInfo } = useNotify();
  const query = useEmailTrackingQuery(true);
  const enable = useEnableEmailTrackingMutation();
  const tracking = query.data;

  const verify = async () => {
    const { data } = await query.refetch();
    if (!data) return;
    if (data.active) showSuccess(t("connection.tracking.verified"));
    else showInfo(t("connection.tracking.notYet"));
  };

  const state = tracking ? stateOf(tracking) : null;

  const recordTone: StatusTone =
    tracking?.record?.status === "verified"
      ? "success"
      : tracking?.record?.status === "failed"
        ? "error"
        : "warning";
  return { t, showSuccess, query, enable, tracking, verify, state, recordTone };
}
