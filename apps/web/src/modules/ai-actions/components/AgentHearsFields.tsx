import { Stack, Text } from "@chakra-ui/react";

import { EventTypesField } from "@/entities/events/EventTypesField";
import { SwitchRow } from "@/design-system/forms/SwitchRow";
import { Notice } from "@/design-system/feedback/Notice";

import { AgentReachFields } from "@/modules/ai-actions/components/AgentReachFields";

import { useAgentHearsFieldsController } from "@/modules/ai-actions/hooks/useAgentHearsFieldsController";
import type { AgentHearsFieldsProps } from "@/modules/ai-actions/hooks/useAgentHearsFieldsController";

/** "O que ele ouve": which events wake the agent, whether also those of what
 *  is with nobody, and when a delivery is over. */
export function AgentHearsFields(props: AgentHearsFieldsProps) {
  const { formData, errors, setField, t, options, heard, handleHeard } =
    useAgentHearsFieldsController(props);

  return (
    <Stack gap="6" data-cy="agent-hears">
      <Text fontSize="sm" color="text.secondary">
        {t("agent.hears.description")}
      </Text>
      <EventTypesField
        options={options}
        labels={{ "action.decided": t("agent.hears.decision") }}
        value={heard}
        onChange={handleHeard}
      />
      {formData.hears["chats.waiting"] ? (
        <Notice tone="info">{t("agent.hears.waitingNote")}</Notice>
      ) : null}
      <Stack gap="4">
        <SwitchRow
          isFlush
          label={t("agent.hears.unassigned")}
          hint={t("agent.hears.unassignedHint")}
          checked={formData.unassigned}
          onChange={(checked) => setField("unassigned", checked)}
        />
        {formData.unassigned ? (
          <AgentReachFields
            formData={formData}
            errors={errors}
            setField={setField}
          />
        ) : null}
      </Stack>
      {formData.responseWebhookUrl.trim() ? (
        <SwitchRow
          isFlush
          label={t("agent.hears.confirmsDone")}
          hint={t("agent.hears.confirmsDoneHint")}
          checked={formData.confirmsDone}
          onChange={(checked) => setField("confirmsDone", checked)}
        />
      ) : (
        <Notice tone="info">{t("agent.hears.pull")}</Notice>
      )}
    </Stack>
  );
}
