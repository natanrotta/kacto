import { ScopeField } from "@/entities/events/ScopeField";

import { useAgentReachFieldsController } from "@/modules/ai-actions/hooks/useAgentReachFieldsController";
import type { AgentReachFieldsProps } from "@/modules/ai-actions/hooks/useAgentReachFieldsController";

/** Of which pipelines and devices the agent hears what is with nobody. */
export function AgentReachFields(props: AgentReachFieldsProps) {
  const {
    formData,
    errors,
    setField,
    hidesDevices,
    t,
    hasPipelines,
    pipelines,
    devices,
    deviceOptions,
  } = useAgentReachFieldsController(props);

  return (
    <>
      {hasPipelines ? (
        <ScopeField
          label={t("agent.hears.pipelines")}
          allLabel={t("agent.hears.allPipelines")}
          selectedLabel={t("agent.hears.selected")}
          scope={formData.pipelineScope}
          onScopeChange={(value) => setField("pipelineScope", value)}
          options={pipelines.data}
          isError={pipelines.isError && !pipelines.data}
          loadError={t("agent.hears.pipelinesError")}
          deletedNotice={t("agent.hears.deletedPipeline")}
          value={formData.pipelineIds}
          onChange={(value) => setField("pipelineIds", value)}
          error={errors.pipelineIds ? t("agent.hears.noPipeline") : undefined}
        />
      ) : null}
      {hidesDevices ? null : (
        <ScopeField
          label={t("agent.hears.devices")}
          allLabel={t("agent.hears.allDevices")}
          selectedLabel={t("agent.hears.selectedDevices")}
          scope={formData.deviceScope}
          onScopeChange={(value) => setField("deviceScope", value)}
          options={deviceOptions}
          isError={devices.isError && !devices.data}
          loadError={t("agent.hears.devicesError")}
          deletedNotice={t("agent.hears.deletedDevice")}
          value={formData.deviceIds}
          onChange={(value) => setField("deviceIds", value)}
          error={errors.deviceIds ? t("agent.hears.noDevice") : undefined}
        />
      )}
    </>
  );
}
