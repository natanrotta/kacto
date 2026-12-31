import { useContext, useMemo } from "react";

import { useTranslation } from "react-i18next";
import { AGENT_EVENT_TYPES, readableEventTypes } from "@kacto/shared-types";
import { FeatureContext } from "@/core/access/FeatureContext";

import type {
  AgentEventType,
  AgentHears,
} from "@/modules/ai-actions/domain/entities/Agent";

import type {
  AgentForm,
  AgentFormErrors,
  SetAgentField,
} from "@/modules/ai-actions/utils/agentForm";

export interface AgentHearsFieldsProps {
  formData: AgentForm;
  errors: AgentFormErrors;
  setField: SetAgentField;
}
export function useAgentHearsFieldsController({
  formData,
  errors,
  setField,
}: AgentHearsFieldsProps) {
  const { t } = useTranslation("aiActions");
  const features = useContext(FeatureContext);
  const options = useMemo(() => {
    const readable = new Set<string>(readableEventTypes(features, true));
    return AGENT_EVENT_TYPES.filter((type) => readable.has(type));
  }, [features]);
  const heard = AGENT_EVENT_TYPES.filter((type) => formData.hears[type]);

  const handleHeard = (types: AgentEventType[]) =>
    setField(
      "hears",
      Object.fromEntries(
        AGENT_EVENT_TYPES.map((type) => [type, types.includes(type)]),
      ) as AgentHears,
    );
  return { formData, errors, setField, t, options, heard, handleHeard };
}
