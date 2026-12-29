import { useCallback, useMemo, useState } from "react";

import { useTranslation } from "react-i18next";
import { API_TOKEN_AGENT_ACCESS } from "@kacto/shared-types";

import { useFormState } from "@/shared/hooks/useFormState";
import { useCreateApiTokenMutation } from "@/modules/account/application/mutations/useApiTokensMutations";
import {
  apiTokenValidators,
  buildApiTokenInput,
  INITIAL_API_TOKEN_FORM,
  type ApiTokenForm,
} from "@/modules/account/utils/apiTokenForm";

export interface CreatedToken {
  id: string;
  token: string;
}

export interface CreateApiTokenModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The account's agents, to choose which ones the token connects as. */
  agents: { id: string; name: string; color: number }[];
  /** Receives the clear token, which the screen shows until it closes. */
  onCreated: (created: CreatedToken) => void;
}
export function useCreateApiTokenModalController({
  isOpen,
  onClose,
  agents,
  onCreated,
}: CreateApiTokenModalProps) {
  const { t } = useTranslation("settings");
  const createToken = useCreateApiTokenMutation();
  const { formData, errors, setField, validate, reset } =
    useFormState<ApiTokenForm>(INITIAL_API_TOKEN_FORM, apiTokenValidators);
  const [token, setToken] = useState<string | null>(null);

  const handleClose = useCallback(() => {
    reset();
    setToken(null);
    onClose();
  }, [reset, onClose]);

  const handleCreate = () => {
    if (!validate()) return;
    createToken.mutate(buildApiTokenInput(formData), {
      onSuccess: ({ token: value, apiToken }) => {
        setToken(value);
        onCreated({ id: apiToken.id, token: value });
        // The mutation would keep the token until this page closes.
        createToken.reset();
      },
    });
  };

  const isSelected = formData.agentAccess === "selected";
  const accessOptions = useMemo(
    () =>
      API_TOKEN_AGENT_ACCESS.map((access) => ({
        value: access,
        label: t(`apiToken.access.${access}`),
      })),
    [t],
  );
  return {
    isOpen,
    agents,
    t,
    createToken,
    formData,
    errors,
    setField,
    token,
    handleClose,
    handleCreate,
    isSelected,
    accessOptions,
  };
}
