import { useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import type { EmailConnection } from "@/modules/email-marketing/domain/entities/EmailMarketing";

import {
  useDisconnectEmailMutation,
  useTestEmailConnectionMutation,
} from "@/modules/email-marketing/application/mutations/useEmailConnectionMutations";

export function useConnectedPanelController({
  connection,
}: {
  connection: EmailConnection;
}) {
  const { t } = useTranslation("emailMarketing");
  const { showSuccess } = useNotify();
  const [isReplacing, setIsReplacing] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const test = useTestEmailConnectionMutation();
  const disconnect = useDisconnectEmailMutation();
  const isInvalid = connection.status === "INVALID";
  const isPaused = connection.status === "PAUSED";
  // A pause MillionSend lifted is not news once "Testar conexão" resumed.
  const alert = connection.deliverabilityAlert;

  const handleTest = () =>
    test.mutate(undefined, {
      onSuccess: (check) =>
        showSuccess(
          t("connection.testOk", {
            sent: check.sentToday,
            count: check.dailyLimit,
          }),
        ),
    });
  return {
    connection,
    t,
    isReplacing,
    setIsReplacing,
    isConfirming,
    setIsConfirming,
    test,
    disconnect,
    isInvalid,
    isPaused,
    alert,
    handleTest,
  };
}
