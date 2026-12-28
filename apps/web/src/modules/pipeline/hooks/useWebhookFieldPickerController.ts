import { useState } from "react";

import { useTranslation } from "react-i18next";
import { PIPELINE_WEBHOOK_FIELDS } from "@pingo/shared-types";
import type { CustomFieldTemplate, RecordKind } from "@/modules/custom-fields";
import {
  matchesSearch,
  targetKey,
  type WebhookTarget,
} from "@/modules/pipeline/utils/webhookFields";

export interface WebhookTemplates {
  /** Undefined while they load. */
  list: CustomFieldTemplate[] | undefined;
  isError: boolean;
  onRetry: () => void;
}

export interface WebhookFieldPickerProps {
  label: string;
  value: WebhookTarget | null;
  /** The keys of the targets other lines fill. */
  used: ReadonlySet<string>;
  /** Whose custom fields are offered. */
  kinds: readonly RecordKind[];
  templates: WebhookTemplates;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isInvalid: boolean;
  onChange: (target: WebhookTarget, label: string) => void;
}
export function useWebhookFieldPickerController({
  label,
  value,
  used,
  kinds,
  templates,
  open,
  onOpenChange,
  isInvalid,
  onChange,
}: WebhookFieldPickerProps) {
  const { t } = useTranslation("pipeline");
  const [search, setSearch] = useState("");
  const offered = (templates.list ?? []).filter(
    (template) => !template.isArchived && template.fields.length > 0,
  );
  const groups: {
    id: string;
    title: string;
    options: { target: WebhookTarget; name: string }[];
  }[] = [
    {
      id: "basic",
      title: t("webhooks.records.contact"),
      options: PIPELINE_WEBHOOK_FIELDS.map((field) => ({
        target: { field },
        name: t(`webhooks.fields.${field}`),
      })),
    },
    ...kinds.flatMap((kind) =>
      offered.map((template) => ({
        id: `${kind}:${template.id}`,
        title: `${t(`webhooks.records.${kind}`)} · ${template.name}`,
        options: template.fields.map((field) => ({
          target: { kind, templateId: template.id, fieldId: field.id },
          name: field.label,
        })),
      })),
    ),
  ];
  const shown = groups
    .map((group) => ({
      ...group,
      options: group.options.filter(({ name }) =>
        matchesSearch(search, name, group.title),
      ),
    }))
    .filter((group) => group.options.length > 0);
  const selected = value ? targetKey(value) : null;
  const setOpen = (next: boolean) => {
    onOpenChange(next);
    if (!next) setSearch("");
  };
  return {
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
  };
}
