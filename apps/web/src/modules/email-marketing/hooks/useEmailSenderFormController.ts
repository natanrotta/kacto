import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";
import type { EmailConnection } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { useUpdateEmailSenderMutation } from "@/modules/email-marketing/application/mutations/useEmailConnectionMutations";
import {
  connectionFailure,
  validateConnection,
  type ConnectionErrors,
} from "@/modules/email-marketing/utils/connectionForm";

export interface EmailSenderFormProps {
  connection: EmailConnection;
}

type SenderField = "fromName" | "fromEmail" | "replyTo";
export function useEmailSenderFormController({
  connection,
}: EmailSenderFormProps) {
  const { t } = useTranslation("emailMarketing");
  const { t: tc } = useTranslation("common");
  const { showSuccess, showError } = useNotify();
  const update = useUpdateEmailSenderMutation();
  const saved = {
    fromName: connection.fromName,
    fromEmail: connection.fromEmail,
    replyTo: connection.replyTo ?? "",
  };
  // `null` while untouched: the fields follow the saved sender.
  const [draft, setDraft] = useState<typeof saved | null>(null);
  const [errors, setErrors] = useState<ConnectionErrors>({});
  const value = draft ?? saved;
  const isDirty =
    value.fromName.trim() !== saved.fromName ||
    value.fromEmail.trim() !== saved.fromEmail ||
    value.replyTo.trim() !== saved.replyTo;

  const change = (field: SenderField) => (next: string) => {
    setDraft({ ...value, [field]: next });
    setErrors((state) => ({ ...state, [field]: undefined }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isDirty || update.isPending) return;
    const invalid = validateConnection({ ...value, apiKey: "" }, false);
    if (Object.keys(invalid).length > 0) {
      setErrors(
        Object.fromEntries(
          Object.entries(invalid).map(([field, key]) => [field, t(key)]),
        ),
      );
      return;
    }
    update.mutate(
      {
        fromName: value.fromName.trim(),
        fromEmail: value.fromEmail.trim(),
        replyTo: value.replyTo.trim() || null,
      },
      {
        onSuccess: () => {
          setDraft(null);
          showSuccess(t("connection.senderSaved"));
        },
        onError: (error) => {
          const failure = connectionFailure(error);
          if (!failure) return showError(error);
          const fields = { ...failure.fields };
          if (failure.sendingDomains?.length) {
            fields.fromEmail = `${fields.fromEmail ?? ""} ${t(
              "connection.sendingDomainsInline",
              { domains: failure.sendingDomains.join(", ") },
            )}`.trim();
          }
          setErrors(fields);
        },
      },
    );
  };
  return {
    t,
    tc,
    update,
    setDraft,
    errors,
    setErrors,
    value,
    isDirty,
    change,
    handleSubmit,
  };
}
