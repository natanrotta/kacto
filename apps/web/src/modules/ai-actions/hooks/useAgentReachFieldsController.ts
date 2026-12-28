import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useFeature } from "@/core/access/FeatureContext";

import { useAgentPipelinesQuery } from "@/modules/ai-actions/application/queries/useAgentPipelines";
import type {
  AgentReachErrors,
  AgentReachForm,
} from "@/modules/ai-actions/utils/agentForm";
import { useDevicesListQuery } from "@/modules/devices";

export interface AgentReachFieldsProps {
  formData: AgentReachForm;
  errors: AgentReachErrors;
  setField: (
    ...change: {
      [Field in keyof AgentReachForm]: [
        field: Field,
        value: AgentReachForm[Field],
      ];
    }[keyof AgentReachForm]
  ) => void;
  /** For an agent that hears of no deal, or of no conversation. */
  hidesPipelines?: boolean;
  hidesDevices?: boolean;
}
export function useAgentReachFieldsController({
  formData,
  errors,
  setField,
  hidesPipelines = false,
  hidesDevices = false,
}: AgentReachFieldsProps) {
  const { t } = useTranslation("aiActions");
  const hasPipelines = useFeature("PIPELINE") && !hidesPipelines;
  const pipelines = useAgentPipelinesQuery(hasPipelines);
  const devices = useDevicesListQuery();
  const deviceOptions = useMemo(
    () => devices.data?.map(({ id, name }) => ({ id, label: name })),
    [devices.data],
  );
  return {
    formData,
    errors,
    setField,
    hidesDevices,
    t,
    hasPipelines,
    pipelines,
    devices,
    deviceOptions,
  };
}
