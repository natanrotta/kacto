import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import type { EmailWebhookStatus } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { useRegisterEmailWebhookMutation } from "@/modules/email-marketing/application/mutations/useEmailConnectionMutations";

export function useEmailWebhookCardController({
  webhook,
}: {
  webhook: EmailWebhookStatus;
}) {
  const { t } = useTranslation("emailMarketing");
  const { showSuccess } = useNotify();
  const register = useRegisterEmailWebhookMutation();
  const isRegistered =
    webhook.registeredAt !== null && webhook.problem === null;
  return { webhook, t, showSuccess, register, isRegistered };
}
