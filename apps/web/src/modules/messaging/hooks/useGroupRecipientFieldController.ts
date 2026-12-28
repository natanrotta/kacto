import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ErrorCodes } from "@pingo/shared-types";
import { AppError } from "@/core/errors/AppError";

import { useDeviceGroupsQuery } from "@/modules/devices";

export interface GroupRecipientFieldProps {
  deviceId: string;
  value: string;
  onChange: (groupJid: string) => void;
  error?: string;
}
export function useGroupRecipientFieldController({
  deviceId,
  value,
  onChange,
  error,
}: GroupRecipientFieldProps) {
  const { t } = useTranslation("sandbox");
  const groupsQuery = useDeviceGroupsQuery(deviceId, true);

  const options = useMemo(
    () =>
      (groupsQuery.data ?? []).map((group) => ({
        value: group.jid,
        label: group.name || group.jid,
      })),
    [groupsQuery.data],
  );

  const isOffline =
    groupsQuery.error instanceof AppError &&
    groupsQuery.error.code === ErrorCodes.DEVICE_OFFLINE;
  const placeholder = isOffline
    ? t("fields.groupOffline")
    : groupsQuery.isError
      ? t("fields.groupError")
      : groupsQuery.isLoading
        ? t("fields.groupLoading")
        : options.length === 0
          ? t("fields.groupEmpty")
          : t("fields.groupPlaceholder");
  return { value, onChange, error, t, options, placeholder };
}
