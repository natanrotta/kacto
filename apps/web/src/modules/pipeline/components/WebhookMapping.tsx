import { FieldError } from "@/design-system/forms/FieldError";

import {
  Box,
  Button,
  Flex,
  Icon,
  IconButton,
  Stack,
  Text,
} from "@chakra-ui/react";

import {
  MAX_CUSTOM_TEMPLATES_PER_RECORD,
  PIPELINE_WEBHOOK_LIMITS,
} from "@kacto/shared-types";
import type { RecordKind } from "@/modules/custom-fields";

import {
  isCustomTarget,
  targetKey,
} from "@/modules/pipeline/utils/webhookFields";
import {
  FiArrowRight,
  FiPlus,
  FiTrash2,
} from "@/design-system/foundations/icons";
import { FormField } from "@/design-system/forms/FormField";
import { WebhookFieldPicker } from "@/modules/pipeline/components/WebhookFieldPicker";
import { useWebhookMappingController } from "@/modules/pipeline/hooks/useWebhookMappingController";
import type { WebhookMappingProps } from "@/modules/pipeline/hooks/useWebhookMappingController";

const CONTACT_ONLY: readonly RecordKind[] = ["contact"];
const BOTH: readonly RecordKind[] = ["contact", "deal"];

/** From each JSON key to the field it fills in Kacto CRM. */
export function WebhookMapping(props: WebhookMappingProps) {
  const {
    rows,
    isDeal,
    templates,
    problems,
    onChange,
    t,
    openRow,
    setOpenRow,
    customs,
    canAdd,
    setRow,
    addRow,
    errorOf,
    keySuggestedFor,
    isOwnKey,
    isArchived,
  } = useWebhookMappingController(props);

  return (
    <Stack gap="2">
      <Flex align="baseline" gap="2" wrap="wrap">
        <Text fontSize="sm" fontWeight="medium" color="text.secondary">
          {t("webhooks.form.mapping")}
        </Text>
        <Text fontSize="xs" color="text.muted">
          {t("webhooks.form.mappingHint")}
        </Text>
      </Flex>
      {rows.map((row, index) => {
        const n = String(index + 1);
        const error = errorOf(row);
        return (
          <Flex
            key={row.rowId}
            align="flex-start"
            gap="2"
            data-cy="pipeline-webhook-row"
          >
            <Box flex="2" minW={0}>
              <FormField
                aria-label={t("webhooks.form.keyLabel", { n })}
                value={row.key}
                onChange={(key) => setRow(row.rowId, { key })}
                textStyle="mono"
                fontSize="sm"
                maxLength={PIPELINE_WEBHOOK_LIMITS.keyMax}
                error={
                  problems?.rowIds.includes(row.rowId)
                    ? t("webhooks.form.errors.key")
                    : undefined
                }
                data-cy="pipeline-webhook-key"
              />
            </Box>
            <Flex h="10" align="center" flexShrink={0}>
              <Icon boxSize="3.5" color="text.muted" aria-hidden>
                <FiArrowRight />
              </Icon>
            </Flex>
            <Stack flex="3" minW={0} gap="1">
              <WebhookFieldPicker
                label={t("webhooks.form.fieldLabel", { n })}
                value={row.target}
                used={
                  new Set(
                    rows.flatMap((other) =>
                      other.rowId !== row.rowId && other.target
                        ? [targetKey(other.target)]
                        : [],
                    ),
                  )
                }
                kinds={isDeal ? BOTH : CONTACT_ONLY}
                templates={templates}
                open={openRow === row.rowId}
                onOpenChange={(open) => setOpenRow(open ? row.rowId : null)}
                isInvalid={Boolean(error)}
                onChange={(target, label) =>
                  setRow(row.rowId, {
                    target,
                    ...(isCustomTarget(target) && isOwnKey(row)
                      ? { key: keySuggestedFor(label, row) }
                      : {}),
                  })
                }
              />
              {error ? (
                <FieldError>{error}</FieldError>
              ) : isArchived(row) ? (
                <Text fontSize="xs" color="status.warning.fg">
                  {t("webhooks.form.archived")}
                </Text>
              ) : null}
            </Stack>
            <Flex h="10" align="center" flexShrink={0}>
              <IconButton
                aria-label={t("webhooks.form.removeRow", { n })}
                variant="ghost"
                size="sm"
                color="text.muted"
                disabled={rows.length === 1}
                onClick={() =>
                  onChange((current) =>
                    current.filter((other) => other.rowId !== row.rowId),
                  )
                }
                data-cy="pipeline-webhook-remove-row"
              >
                <FiTrash2 />
              </IconButton>
            </Flex>
          </Flex>
        );
      })}
      {canAdd ? (
        <Button
          alignSelf="flex-start"
          size="xs"
          variant="ghost"
          onClick={addRow}
          data-cy="pipeline-webhook-add-row"
        >
          <FiPlus aria-hidden />
          {t("webhooks.form.addRow")}
        </Button>
      ) : null}
      {customs.length > 0 ? (
        <Text fontSize="xs" color="text.muted">
          {t("webhooks.form.customHint")}
        </Text>
      ) : null}
      {problems?.fields ? (
        <FieldError>
          {t(problems.fields, { max: MAX_CUSTOM_TEMPLATES_PER_RECORD })}
        </FieldError>
      ) : null}
    </Stack>
  );
}
