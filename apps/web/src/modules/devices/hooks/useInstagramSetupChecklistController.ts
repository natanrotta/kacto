import { useTranslation } from "react-i18next";

import { useInstagramSetupQuery } from "@/modules/devices/application/queries/useInstagramDevices";

export function useInstagramSetupChecklistController() {
  const { t } = useTranslation("devices");
  const { data: setup, isError, refetch } = useInstagramSetupQuery();
  return { t, setup, isError, refetch };
}
