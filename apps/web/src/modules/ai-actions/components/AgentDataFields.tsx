import { Box, Flex, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { AGENT_COLOR_COUNT } from "@kacto/shared-types";
import { FormField } from "@/design-system/forms/FormField";
import { SecretField } from "@/design-system/forms/SecretField";
import { SwitchRow } from "@/design-system/forms/SwitchRow";
import { AgentAvatar } from "@/entities/assignees/AgentAvatar";
import { CopyField } from "@/design-system/forms/CopyField";
import { Notice } from "@/design-system/feedback/Notice";
import { agentColorToken } from "@/entities/assignees/agentColors";
import { agentMcpUrl } from "@/modules/ai-actions/utils/agentMcpUrl";
import { formatShortDate } from "@/shared/utils/date/date";
import type { Agent } from "@/modules/ai-actions/domain/entities/Agent";
import type {
  AgentForm,
  AgentFormErrors,
  SetAgentField,
} from "@/modules/ai-actions/utils/agentForm";

const COLORS = Array.from({ length: AGENT_COLOR_COUNT }, (_, index) => index);

interface AgentDataFieldsProps {
  /** The agent being edited; null while a new one is made. */
  agent: Agent | null;
  formData: AgentForm;
  errors: AgentFormErrors;
  setField: SetAgentField;
}

/** "Dados": who the agent is, the URL it connects at, where what wakes it
 *  goes, and whether it is on. */
export function AgentDataFields({
  agent,
  formData,
  errors,
  setField,
}: AgentDataFieldsProps) {
  const { t } = useTranslation("aiActions");

  return (
    <Stack gap={5}>
      <Flex align="center" gap="3">
        <AgentAvatar color={formData.color} size={44} />
        <Box minW={0}>
          <Text fontSize="sm" fontWeight="semibold" truncate>
            {formData.name.trim() || t("agent.newName")}
          </Text>
          <Text fontSize="xs" color="text.muted">
            {agent
              ? t(`agent.origin.${agent.source}`, {
                  date: formatShortDate(agent.createdAt),
                })
              : t("agent.notSaved")}
          </Text>
        </Box>
      </Flex>

      <FormField
        label={t("agent.name")}
        placeholder={t("agent.namePlaceholder")}
        maxLength={60}
        autoFocus={!agent}
        value={formData.name}
        onChange={(value) => setField("name", value)}
        error={errors.name ? t("agent.errors.name") : undefined}
      />

      <Stack gap={2}>
        <Text textStyle="label">{t("agent.color")}</Text>
        <Flex role="radiogroup" aria-label={t("agent.color")} gap="2">
          {COLORS.map((color) => (
            <Box
              as="button"
              key={color}
              // @ts-expect-error a native button attribute on a Box
              type="button"
              role="radio"
              aria-checked={formData.color === color}
              aria-label={t(`agent.colors.${color}`)}
              title={t(`agent.colors.${color}`)}
              boxSize="7"
              borderRadius="full"
              cursor="pointer"
              bg={agentColorToken(color)}
              outline="2px solid"
              outlineOffset="2px"
              outlineColor={
                formData.color === color ? "border.brand" : "transparent"
              }
              _focusVisible={{ outlineColor: "border.focus" }}
              onClick={() => setField("color", color)}
            />
          ))}
        </Flex>
      </Stack>

      {agent ? (
        <Stack gap={1.5}>
          <CopyField
            label={t("agent.url")}
            copyLabel={t("agent.copyUrl")}
            value={agentMcpUrl(agent.key)}
          />
          <Text fontSize="xs" color="text.muted">
            {t("agent.urlHelp")}
          </Text>
        </Stack>
      ) : (
        <Notice tone="info">{t("agent.urlAfterSave")}</Notice>
      )}

      <FormField
        label={t("agent.webhook")}
        placeholder="https://"
        type="url"
        inputMode="url"
        value={formData.responseWebhookUrl}
        onChange={(value) => {
          setField("responseWebhookUrl", value);
          setField("responseWebhookReceiverSecret", "");
        }}
        error={
          errors.responseWebhookUrl ? t("agent.errors.webhook") : undefined
        }
        helperText={t("agent.webhookHelp")}
      />

      {formData.responseWebhookUrl.trim() && (
        <SecretField
          label={t("agent.receiverSecret")}
          placeholder="whsec_…"
          value={formData.responseWebhookReceiverSecret}
          onChange={(value) => setField("responseWebhookReceiverSecret", value)}
          helperText={t("agent.receiverSecretHelp")}
          error={
            errors.responseWebhookReceiverSecret
              ? t("agent.receiverSecretInvalid")
              : undefined
          }
        />
      )}

      <SwitchRow
        isFlush
        label={t("agent.active")}
        hint={t(formData.active ? "agent.activeOn" : "agent.activeOff")}
        checked={formData.active}
        onChange={(checked) => setField("active", checked)}
      />
    </Stack>
  );
}
