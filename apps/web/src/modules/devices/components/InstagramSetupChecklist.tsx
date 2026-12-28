import { SetupChecklist } from "@/modules/devices/components/SetupChecklist";

import { useInstagramSetupChecklistController } from "@/modules/devices/hooks/useInstagramSetupChecklistController";

/** What is left to do in Meta's console and in the Instagram app. */
export function InstagramSetupChecklist() {
  const { t, setup, isError, refetch } = useInstagramSetupChecklistController();

  return (
    <SetupChecklist
      setup={setup}
      isError={isError}
      onRetry={() => void refetch()}
      textsKey="instagramSetup"
      moreSteps={[
        t("instagramSetup.steps.access"),
        t("instagramSetup.steps.review"),
        t("instagramSetup.steps.test"),
      ]}
      dataCy="instagram-setup"
    />
  );
}
