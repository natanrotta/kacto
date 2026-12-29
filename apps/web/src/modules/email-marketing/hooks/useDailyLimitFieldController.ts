import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import type { EmailConnection } from "@/modules/email-marketing/domain/entities/EmailMarketing";

import { useUpdateEmailSenderMutation } from "@/modules/email-marketing/application/mutations/useEmailConnectionMutations";
import { dailyLimitFailure } from "@/modules/email-marketing/utils/connectionForm";

export function useDailyLimitFieldController({
  connection,
}: {
  connection: EmailConnection;
}) {
  const { t } = useTranslation("emailMarketing");
  const { showSuccess, showError } = useNotify();
  const update = useUpdateEmailSenderMutation();
  const [value, setValue] = useState(String(connection.dailyLimit));
  const [error, setError] = useState<string | undefined>();
  const max = connection.planDailyLimit;
  const number = Number(value);
  const isDirty = value.trim() !== String(connection.dailyLimit);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isDirty || update.isPending) return;
    if (!Number.isInteger(number) || number < 1 || number > max) {
      setError(t("connection.dailyLimitRange", { max }));
      return;
    }
    update.mutate(
      { dailyLimit: number },
      {
        onSuccess: () => showSuccess(t("connection.dailyLimitSaved")),
        onError: (failure) => {
          const refused = dailyLimitFailure(failure);
          if (!refused) showError(failure);
          else if ("message" in refused) setError(refused.message);
          else
            setError(
              t("connection.dailyLimitRange", { max: refused.max || max }),
            );
        },
      },
    );
  };
  return {
    t,
    update,
    value,
    setValue,
    error,
    setError,
    max,
    isDirty,
    handleSubmit,
  };
}
