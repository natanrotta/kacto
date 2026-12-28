import { useTranslation } from "react-i18next";

import { useOfficialSetupQuery } from "@/modules/devices/application/queries/useOfficialDevices";

export function useOfficialSetupChecklistController() {
  const { t } = useTranslation("devices");
  const { data: setup, isError, refetch } = useOfficialSetupQuery();
  return { t, setup, isError, refetch };
}
