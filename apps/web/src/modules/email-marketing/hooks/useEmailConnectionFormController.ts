import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";
import type { EmailConnection } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { useSaveEmailConnectionMutation } from "@/modules/email-marketing/application/mutations/useEmailConnectionMutations";
import {
  connectionFailure,
  validateConnection,
  type ConnectionDraft,
  type ConnectionErrors,
  type ConnectionField,
} from "@/modules/email-marketing/utils/connectionForm";

export interface EmailConnectionFormProps {
  /** The connection whose key is replaced; absent to connect. */
  current?: EmailConnection;
  onCancel?: () => void;
  onSaved?: () => void;
}
export function useEmailConnectionFormController({
  current,
  onCancel,
  onSaved,
}: EmailConnectionFormProps) {
  const { t } = useTranslation("emailMarketing");
  const { t: tc } = useTranslation("common");
  const { showSuccess, showError } = useNotify();
  const save = useSaveEmailConnectionMutation();
  const [draft, setDraft] = useState<ConnectionDraft>({
    apiKey: "",
    fromName: current?.fromName ?? "",
    fromEmail: current?.fromEmail ?? "",
    replyTo: current?.replyTo ?? "",
  });
  const [errors, setErrors] = useState<ConnectionErrors>({});
  const [sendingDomains, setSendingDomains] = useState<string[] | null>(null);

  const change = (field: ConnectionField) => (value: string) => {
    setDraft((state) => ({ ...state, [field]: value }));
    setErrors((state) => ({ ...state, [field]: undefined }));
    if (field === "fromEmail") setSendingDomains(null);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const invalid = validateConnection(draft, true);
    if (Object.keys(invalid).length > 0) {
      setErrors(
        Object.fromEntries(
          Object.entries(invalid).map(([field, key]) => [field, t(key)]),
        ),
      );
      return;
    }
    save.mutate(
      {
        apiKey: draft.apiKey.trim(),
        fromName: draft.fromName.trim(),
        fromEmail: draft.fromEmail.trim(),
        replyTo: draft.replyTo.trim() || null,
      },
      {
        onSuccess: () => {
          showSuccess(
            current ? t("connection.keyReplaced") : t("connection.connected"),
          );
          onSaved?.();
        },
        onError: (error) => {
          const failure = connectionFailure(error);
          if (!failure) return showError(error);
          setErrors(failure.fields);
          setSendingDomains(failure.sendingDomains);
        },
      },
    );
  };
  return {
    current,
    onCancel,
    t,
    tc,
    save,
    draft,
    errors,
    sendingDomains,
    change,
    handleSubmit,
  };
}
