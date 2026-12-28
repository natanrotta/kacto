import { useTranslation } from "react-i18next";
import {
  type CustomFieldTemplate,
  FIELD_TYPE_ICONS,
} from "@/modules/custom-fields";
import {
  findCustomField,
  isCustomTarget,
  type WebhookTarget,
} from "@/modules/pipeline/utils/webhookFields";
import { WEBHOOK_FIELD_ICONS } from "@/modules/pipeline/utils/webhookDisplay";
import { FiType } from "@/design-system/foundations/icons";

export interface WebhookFieldLabelProps {
  target: WebhookTarget;
  /** Undefined while they load. */
  templates: readonly CustomFieldTemplate[] | undefined;
  /** Leaves out whose the field is: a list that says it above. */
  isPlain?: boolean;
}
export function useWebhookFieldLabelController({
  target,
  templates,
  isPlain = false,
}: WebhookFieldLabelProps) {
  const { t } = useTranslation("pipeline");
  const found = isCustomTarget(target)
    ? findCustomField(templates, target)
    : undefined;
  const icon = !isCustomTarget(target)
    ? WEBHOOK_FIELD_ICONS[target.field]
    : found
      ? FIELD_TYPE_ICONS[found.field.type]
      : FiType;
  const name = !isCustomTarget(target)
    ? t(`webhooks.fields.${target.field}`)
    : found
      ? found.field.label
      : t(templates ? "webhooks.fields.gone" : "webhooks.fields.custom");
  return { target, isPlain, t, found, icon, name };
}
