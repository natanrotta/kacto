import { Button, Flex, Icon, Stack, Text } from "@chakra-ui/react";

import type { AssigneeDTO } from "@kacto/shared-types";

import { FiAlertTriangle, FiCheck } from "@/design-system/foundations/icons";
import { AssigneeAvatar } from "@/entities/assignees/AssigneeAvatar";

import {
  PickerField,
  PickerOption,
} from "@/modules/pipeline/components/PickerField";
import { useWebhookAssigneeFieldController } from "@/modules/pipeline/hooks/useWebhookAssigneeFieldController";
import type { WebhookAssigneeFieldProps } from "@/modules/pipeline/hooks/useWebhookAssigneeFieldController";
import { isSame } from "@/modules/pipeline/hooks/useWebhookAssigneeFieldController";

/** Who gets each lead, and its deal when the webhook makes one: an agent, a member or nobody, saved as
 *  soon as it is chosen. Says so when the one chosen can no longer get it. */
export function WebhookAssigneeField(props: WebhookAssigneeFieldProps) {
  const {
    webhook,
    canChoose,
    t,
    isOpen,
    setIsOpen,
    choices,
    save,
    assignee,
    choose,
  } = useWebhookAssigneeFieldController(props);

  const who = (value: AssigneeDTO | null) => (
    <>
      <AssigneeAvatar assignee={value} size={24} />
      <Text
        flex="1"
        fontSize="sm"
        fontWeight="medium"
        color="text.primary"
        truncate
      >
        {value?.name ?? t("webhooks.assignee.nobody")}
      </Text>
    </>
  );

  return (
    <Stack gap="1.5" data-cy="pipeline-webhook-assignee">
      {canChoose ? (
        <PickerField
          label={t("webhooks.assignee.label")}
          open={isOpen}
          onOpenChange={setIsOpen}
          value={who(assignee)}
          data-cy="pipeline-webhook-assignee-field"
        >
          <Stack
            role="listbox"
            aria-label={t("webhooks.assignee.label")}
            gap="0.5"
            p="1.5"
            maxH="280px"
            overflowY="auto"
          >
            {[null, ...(choices.data ?? [])].map((choice) => (
              <PickerOption
                key={choice ? `${choice.type}:${choice.id}` : "nobody"}
                isSelected={isSame(choice, assignee)}
                isDisabled={save.isPending}
                onSelect={() => choose(choice)}
              >
                {who(choice)}
                {isSame(choice, assignee) ? <FiCheck aria-hidden /> : null}
              </PickerOption>
            ))}
            {choices.hasNextPage && (
              <Button
                size="sm"
                loading={choices.isFetchingNextPage}
                variant="ghost"
                onClick={() => void choices.fetchNextPage()}
              >
                {choices.isFetchNextPageError
                  ? t("common:actions.retry")
                  : t("common:searchSelect.loadMore")}
              </Button>
            )}
            {choices.isError ? (
              <Text px="3" py="1.5" fontSize="xs" color="status.error.fg">
                {t("webhooks.assignee.failed")}
              </Text>
            ) : null}
          </Stack>
        </PickerField>
      ) : (
        <>
          <Text fontSize="sm" fontWeight="medium" color="text.secondary">
            {t("webhooks.assignee.label")}
          </Text>
          <Flex align="center" gap="2.5">
            {who(assignee)}
          </Flex>
        </>
      )}
      {webhook.isAssigneeAvailable ? (
        <Text fontSize="xs" color="text.muted">
          {t(
            webhook.mode === "CONTACT"
              ? "webhooks.assignee.contactHint"
              : "webhooks.assignee.hint",
          )}
        </Text>
      ) : (
        <Flex
          role="alert"
          align="flex-start"
          gap="1.5"
          fontSize="xs"
          color="status.error.fg"
        >
          <Icon boxSize="3.5" mt="0.5" aria-hidden>
            <FiAlertTriangle />
          </Icon>
          {t("webhooks.assignee.unavailable")}
        </Flex>
      )}
    </Stack>
  );
}
