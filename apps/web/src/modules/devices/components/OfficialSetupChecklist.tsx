import { SetupChecklist } from "@/modules/devices/components/SetupChecklist";

import { useOfficialSetupChecklistController } from "@/modules/devices/hooks/useOfficialSetupChecklistController";

/** What is left to do in Meta's console for an official number. */
export function OfficialSetupChecklist() {
  const { t, setup, isError, refetch } = useOfficialSetupChecklistController();

  return (
    <SetupChecklist
      setup={setup}
      isError={isError}
      onRetry={() => void refetch()}
      textsKey="setup"
      moreSteps={[t("setup.steps.live"), t("setup.steps.test")]}
      dataCy="official-setup"
    />
  );
}
