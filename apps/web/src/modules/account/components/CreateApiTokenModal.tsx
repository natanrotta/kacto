import { FieldError } from "@/design-system/forms/FieldError";

import { Flex, Stack, Text } from "@chakra-ui/react";

import { CheckboxField } from "@/design-system/forms/CheckboxField";
import { FormField } from "@/design-system/forms/FormField";
import { AppModal } from "@/design-system/overlays/AppModal";
import { CopyField } from "@/design-system/forms/CopyField";
import { AgentAvatar } from "@/entities/assignees/AgentAvatar";
import { Notice } from "@/design-system/feedback/Notice";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";

import { useCreateApiTokenModalController } from "@/modules/account/hooks/useCreateApiTokenModalController";
import type { CreateApiTokenModalProps } from "@/modules/account/hooks/useCreateApiTokenModalController";
export type { CreatedToken } from "@/modules/account/hooks/useCreateApiTokenModalController";

/** Adds or removes a value, keeping the order of the rest. */
function toggle<T>(values: T[], value: T, isOn: boolean): T[] {
  const others = values.filter((item) => item !== value);
  return isOn ? [...others, value] : others;
}

/**
 * A token: its name and which agents it connects as. What an agent may do is
 * the agent's own policy, never the token's. Once created, its value is shown here once, to be copied.
 */
export function CreateApiTokenModal(props: CreateApiTokenModalProps) {
  const {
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
  } = useCreateApiTokenModalController(props);

  if (token !== null) {
    return (
      <AppModal
        isOpen={isOpen}
        onClose={handleClose}
        title={t("apiToken.created.title")}
        primaryActionLabel={t("apiToken.created.done")}
        onPrimaryAction={handleClose}
        // A stray click must not lose a value that is never shown again.
        isDismissible={false}
      >
        <Stack gap={4}>
          <Notice tone="warning">{t("apiToken.created.description")}</Notice>
          <CopyField
            label={t("apiToken.created.label")}
            copyLabel={t("apiToken.created.copy")}
            value={token}
          />
        </Stack>
      </AppModal>
    );
  }

  const isMissing =
    !formData.name.trim() || (isSelected && formData.agentIds.length === 0);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={handleClose}
      title={t("apiToken.create.title")}
      primaryActionLabel={t("apiToken.create.submit")}
      submitOnEnter
      onPrimaryAction={handleCreate}
      isPrimaryLoading={createToken.isPending}
      isPrimaryDisabled={isMissing}
      // The answer carries the only copy of the token: it must land here.
      isLocked={createToken.isPending}
      scrollBehavior="inside"
    >
      <Stack gap={5}>
        <FormField
          label={t("apiToken.create.name")}
          placeholder={t("apiToken.create.namePlaceholder")}
          maxLength={60}
          autoFocus
          value={formData.name}
          onChange={(value) => setField("name", value)}
          error={
            errors.name ? t("apiToken.create.errors.nameRequired") : undefined
          }
        />

        <Stack gap={2}>
          <Text textStyle="label">{t("apiToken.create.access")}</Text>
          <SegmentedControl
            isFitted
            ariaLabel={t("apiToken.create.access")}
            value={formData.agentAccess}
            onChange={(value) => setField("agentAccess", value)}
            options={accessOptions}
          />
          <Text textStyle="caption" color="text.muted">
            {t(`apiToken.accessHelper.${formData.agentAccess}`)}
          </Text>
        </Stack>

        {isSelected && (
          <Stack gap={3} role="group" aria-label={t("apiToken.create.agents")}>
            <Text textStyle="label">{t("apiToken.create.agents")}</Text>
            {agents.length === 0 ? (
              <Notice tone="info">{t("apiToken.create.noAgents")}</Notice>
            ) : (
              agents.map((agent) => (
                <CheckboxField
                  key={agent.id}
                  label={
                    <Flex as="span" align="center" gap="2">
                      <AgentAvatar color={agent.color} size={20} />
                      {agent.name}
                    </Flex>
                  }
                  checked={formData.agentIds.includes(agent.id)}
                  onChange={(isOn) =>
                    setField(
                      "agentIds",
                      toggle(formData.agentIds, agent.id, isOn),
                    )
                  }
                />
              ))
            )}
            {errors.agentIds && agents.length > 0 && (
              <FieldError>
                {t("apiToken.create.errors.agentRequired")}
              </FieldError>
            )}
          </Stack>
        )}
      </Stack>
    </AppModal>
  );
}
