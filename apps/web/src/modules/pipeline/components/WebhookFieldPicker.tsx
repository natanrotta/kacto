import { Box, Button, Flex, Stack, Text } from "@chakra-ui/react";

import { targetKey } from "@/modules/pipeline/utils/webhookFields";
import { FiCheck } from "@/design-system/foundations/icons";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import {
  PickerField,
  PickerOption,
} from "@/modules/pipeline/components/PickerField";
import { WebhookFieldLabel } from "@/modules/pipeline/components/WebhookFieldLabel";
import { useWebhookFieldPickerController } from "@/modules/pipeline/hooks/useWebhookFieldPickerController";
import type { WebhookFieldPickerProps } from "@/modules/pipeline/hooks/useWebhookFieldPickerController";
export type { WebhookTemplates } from "@/modules/pipeline/hooks/useWebhookFieldPickerController";

/** What a JSON key fills: the contact's own fields, then the custom ones by
 *  model, of the contact and of the deal. */
export function WebhookFieldPicker(props: WebhookFieldPickerProps) {
  const {
    label,
    value,
    used,
    templates,
    open,
    isInvalid,
    onChange,
    t,
    search,
    setSearch,
    offered,
    shown,
    selected,
    setOpen,
  } = useWebhookFieldPickerController(props);

  return (
    <PickerField
      label={label}
      isLabelHidden
      open={open}
      onOpenChange={setOpen}
      isInvalid={isInvalid}
      value={
        value ? (
          <WebhookFieldLabel target={value} templates={templates.list} />
        ) : (
          <Text fontSize="sm" color="text.muted">
            {t("webhooks.form.fieldPlaceholder")}
          </Text>
        )
      }
      data-cy="pipeline-webhook-field"
    >
      {offered.length > 0 ? (
        <Box p="2.5" borderBottomWidth="1px" borderColor="border.subtle">
          <FilterBar
            size="sm"
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder={t("webhooks.form.fieldSearch")}
          />
        </Box>
      ) : null}
      <Stack
        role="listbox"
        aria-label={label}
        gap="2"
        p="1.5"
        maxH="280px"
        overflowY="auto"
        data-cy="pipeline-webhook-field-options"
      >
        {shown.map((group) => (
          <Stack key={group.id} role="group" aria-label={group.title} gap="0.5">
            <Text
              fontSize="xs"
              fontWeight="medium"
              color="text.muted"
              px="3"
              pt="1.5"
              truncate
            >
              {group.title}
            </Text>
            {group.options.map(({ target, name }) => {
              const key = targetKey(target);
              const isUsed = used.has(key);
              return (
                <PickerOption
                  key={key}
                  isSelected={key === selected}
                  isDisabled={isUsed}
                  onSelect={() => {
                    onChange(target, name);
                    setOpen(false);
                  }}
                >
                  <Box flex="1" minW={0} opacity={isUsed ? 0.55 : 1}>
                    <WebhookFieldLabel
                      target={target}
                      templates={templates.list}
                      isPlain
                    />
                  </Box>
                  {isUsed ? (
                    <Text fontSize="xs" color="text.muted" flexShrink={0}>
                      {t("webhooks.form.inUse")}
                    </Text>
                  ) : key === selected ? (
                    <FiCheck aria-hidden />
                  ) : null}
                </PickerOption>
              );
            })}
          </Stack>
        ))}
        {shown.length === 0 ? (
          <Text px="3" py="4" fontSize="sm" color="text.muted">
            {t("webhooks.form.noFields")}
          </Text>
        ) : null}
        {templates.isError ? (
          <Flex align="center" justify="space-between" gap="2" px="3" py="1">
            <Text fontSize="xs" color="text.muted">
              {t("webhooks.form.fieldsFailed")}
            </Text>
            <Button size="xs" variant="ghost" onClick={templates.onRetry}>
              {t("error.retry")}
            </Button>
          </Flex>
        ) : templates.list && offered.length === 0 ? (
          <Text px="3" py="1" fontSize="xs" color="text.muted">
            {t("webhooks.form.noTemplates")}
          </Text>
        ) : null}
      </Stack>
    </PickerField>
  );
}
