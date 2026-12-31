import { CheckboxField } from "@/design-system/forms/CheckboxField";
import {
  fieldOfDraft,
  type TemplateDraft,
} from "@/modules/custom-fields/utils/templateDraft";
import { displayValue } from "@/modules/custom-fields/utils/fieldValue";
import { MAX_BULK_RECORDS } from "@kacto/shared-types";
import { useState } from "react";
import { Box, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { CustomFieldTemplateDetail } from "@/modules/custom-fields/domain/entities/CustomField";
import { useUsageText } from "@/modules/custom-fields/hooks/useUsageText";
import type { TemplateChange } from "@/modules/custom-fields/utils/templateDraft";
import { AppModal } from "@/design-system/overlays/AppModal";
import { Notice } from "@/design-system/feedback/Notice";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";

type Scope = "new" | "all";

interface SaveScopeModalProps {
  template: CustomFieldTemplateDetail;
  changes: TemplateChange[];
  isSaving: boolean;
  onClose: () => void;
  draft: TemplateDraft;
  onSave: (applyToLinked: boolean, fillDefaults: boolean) => void;
}

/** A save of a template that records have: what changes, and whether it goes
 *  to them too. Mount one per opening. */
export function SaveScopeModal({
  template,
  draft,
  changes,
  isSaving,
  onClose,
  onSave,
}: SaveScopeModalProps) {
  const { t } = useTranslation("customFields");
  const usage = useUsageText()(template);
  const [scope, setScope] = useState<Scope>("new");
  const [fill, setFill] = useState(false);
  const tooMany = template.contactCount + template.dealCount > MAX_BULK_RECORDS;
  const defaults = draft.fields.flatMap((field) => {
    if (field.defaultValue === null || !template.impact) return [];
    const counts =
      field.id && field.type === field.savedType
        ? template.impact.fields[field.id]
        : undefined;
    return [
      {
        key: field.key,
        label: field.label,
        value: displayValue(fieldOfDraft(field), field.defaultValue),
        empty: counts?.empty ?? template.impact.records,
        preserved: counts?.preserved ?? 0,
      },
    ];
  });
  const textOf = ({ kind, name, from, answerCount = 0 }: TemplateChange) =>
    kind === "removed" && answerCount > 0
      ? t("scope.change.removedAnswered", { name, count: answerCount })
      : t(`scope.change.${kind}`, { name, from });

  return (
    <AppModal
      isOpen
      onClose={onClose}
      title={t("scope.title")}
      description={t("scope.description", { usage })}
      size="md"
      scrollBehavior="inside"
      isLocked={isSaving}
      primaryActionLabel={t("scope.confirm")}
      isPrimaryLoading={isSaving}
      isPrimaryDisabled={scope === "all" && tooMany}
      onPrimaryAction={() =>
        onSave(scope === "all", scope === "all" && fill && defaults.length > 0)
      }
    >
      <Stack gap="5">
        <Stack gap="1.5">
          <Text textStyle="label" fontSize="sm">
            {t("scope.changes")}
          </Text>
          <Box
            as="ul"
            ps="5"
            listStyleType="disc"
            fontSize="sm"
            color="text.secondary"
            data-cy="custom-template-changes"
          >
            {changes.map((change, index) => (
              <Text as="li" key={index} overflowWrap="anywhere">
                {textOf(change)}
              </Text>
            ))}
          </Box>
        </Stack>
        <SegmentedControl<Scope>
          variant="card"
          ariaLabel={t("scope.choice")}
          value={scope}
          onChange={(value) => {
            setFill(false);
            setScope(value);
          }}
          options={[
            {
              value: "new",
              label: t("scope.new"),
              description: t("scope.newHint"),
            },
            {
              value: "all",
              label: t("scope.all"),
              description: t("scope.allHint", { usage }),
            },
          ]}
        />
        {scope === "all" && tooMany ? (
          <Notice tone="warning">
            {t("scope.limit", { count: MAX_BULK_RECORDS })}
          </Notice>
        ) : (
          <>
            {scope === "all" && defaults.length > 0 && (
              <Stack gap="2">
                <CheckboxField
                  checked={fill}
                  onChange={setFill}
                  label={t("scope.fill")}
                  disabled={isSaving}
                />
                {defaults.map((row) => (
                  <Text
                    key={row.key}
                    textStyle="caption"
                    overflowWrap="anywhere"
                  >
                    {t("scope.preview", row)}
                  </Text>
                ))}
              </Stack>
            )}
            <Notice tone="info">
              {fill ? t("scope.filledNotice") : t(`scope.${scope}Notice`)}
            </Notice>
          </>
        )}
      </Stack>
    </AppModal>
  );
}
