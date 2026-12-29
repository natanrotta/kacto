import { useCallback, useEffect, useState } from "react";

import { useTranslation } from "react-i18next";

import { useFormState } from "@/shared/hooks/useFormState";
import { useNotify } from "@/shared/hooks/useNotify";
import type {
  Agent,
  SavedAgent,
} from "@/modules/ai-actions/domain/entities/Agent";

import {
  useCreateAgentMutation,
  useDeleteAgentMutation,
  useUpdateAgentMutation,
} from "@/modules/ai-actions/application/mutations/useAgentsMutations";
import {
  agentToForm,
  agentValidators,
  buildCreateAgentInput,
  buildUpdateAgentInput,
  INITIAL_AGENT_FORM,
  type AgentForm,
} from "@/modules/ai-actions/utils/agentForm";

export type AgentModalTab =
  "routing" | "data" | "instructions" | "policy" | "hears" | "queue";

export interface AgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The agent to edit; null makes a new one. */
  agent: Agent | null;
}
export function useAgentModalController({
  isOpen,
  onClose,
  agent,
}: AgentModalProps) {
  const { t } = useTranslation("aiActions");
  const { showSuccess } = useNotify();
  const createAgent = useCreateAgentMutation();
  const updateAgent = useUpdateAgentMutation();
  const deleteAgent = useDeleteAgentMutation();
  const { formData, errors, isDirty, setField, validate, reset } =
    useFormState<AgentForm>(INITIAL_AGENT_FORM, agentValidators);
  const [tab, setTab] = useState<AgentModalTab>("data");
  const [secret, setSecret] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Each opening starts from the agent as it is saved.
  useEffect(() => {
    if (!isOpen) return;
    reset(agent ? agentToForm(agent) : INITIAL_AGENT_FORM);
    setTab("data");
    setSecret(null);
  }, [isOpen, agent, reset]);

  const isSaving = createAgent.isPending || updateAgent.isPending;

  const handleSaved = ({ responseWebhookSecret }: SavedAgent) => {
    showSuccess(t(agent ? "agent.saved" : "agent.created"));
    createAgent.reset();
    updateAgent.reset();
    if (responseWebhookSecret) setSecret(responseWebhookSecret);
    else onClose();
  };

  const handleSave = () => {
    if (!validate()) {
      // The tab of the first thing to fix.
      const isValid = (
        field:
          | "name"
          | "responseWebhookUrl"
          | "responseWebhookReceiverSecret"
          | "instructions",
      ) => !agentValidators[field]?.(formData[field], formData);
      if (
        !isValid("name") ||
        !isValid("responseWebhookUrl") ||
        !isValid("responseWebhookReceiverSecret")
      )
        setTab("data");
      else setTab(isValid("instructions") ? "hears" : "instructions");
      return;
    }
    if (!agent) {
      createAgent.mutate(buildCreateAgentInput(formData), {
        onSuccess: handleSaved,
      });
      return;
    }
    const input = buildUpdateAgentInput(agent, formData);
    if (Object.keys(input).length === 0) {
      onClose();
      return;
    }
    updateAgent.mutate({ id: agent.id, input }, { onSuccess: handleSaved });
  };

  const closeDelete = useCallback(() => setIsDeleting(false), []);
  const confirmDelete = () => {
    if (!agent) return;
    deleteAgent.mutate(agent.id, {
      onSuccess: () => {
        setIsDeleting(false);
        showSuccess(t("agent.deleted"));
        onClose();
      },
    });
  };
  return {
    isOpen,
    onClose,
    agent,
    t,
    deleteAgent,
    formData,
    errors,
    isDirty,
    setField,
    tab,
    setTab,
    secret,
    isDeleting,
    setIsDeleting,
    isSaving,
    handleSave,
    closeDelete,
    confirmDelete,
  };
}
