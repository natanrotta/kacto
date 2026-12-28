import { Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { MAX_AGENT_INSTRUCTIONS } from "@pingo/shared-types";
import { TextAreaField } from "@/shared/components/forms/TextAreaField";
import type {
  AgentForm,
  AgentFormErrors,
  SetAgentField,
} from "@/modules/ai-actions/presentation/utils/agentForm";

interface AgentInstructionsFieldProps {
  formData: AgentForm;
  errors: AgentFormErrors;
  setField: SetAgentField;
}

/** "Instruções": how the agent should work, in the words of who set it up. */
export function AgentInstructionsField({
  formData,
  errors,
  setField,
}: AgentInstructionsFieldProps) {
  const { t, i18n } = useTranslation("aiActions");
  const max = MAX_AGENT_INSTRUCTIONS.toLocaleString(i18n.language);

  return (
    <Stack position="relative">
      <Text
        fontSize="xs"
        color="text.muted"
        position="absolute"
        top="0"
        right="0"
        textStyle="numeric"
      >
        {formData.instructions.trim().length.toLocaleString(i18n.language)} /{" "}
        {max}
      </Text>
      <TextAreaField
        label={t("agent.instructions.label")}
        placeholder={t("agent.instructions.placeholder")}
        value={formData.instructions}
        onChange={(value) => setField("instructions", value)}
        error={
          errors.instructions
            ? t("agent.errors.instructions", { max })
            : undefined
        }
        helperText={t("agent.instructions.help")}
        rows={14}
        lineHeight="1.55"
        resize="vertical"
        fontSize="sm"
      />
    </Stack>
  );
}
