import { useState } from "react";

import { useTranslation } from "react-i18next";
import { PIPELINE_WEBHOOK_LIMITS } from "@pingo/shared-types";

import {
  nextFreeField,
  type WebhookDraftProblems,
  type WebhookRow,
} from "@/modules/pipeline/utils/pipelineWebhooks";
import {
  findCustomField,
  isCustomTarget,
  suggestedKey,
} from "@/modules/pipeline/utils/webhookFields";

import { type WebhookTemplates } from "@/modules/pipeline/components/WebhookFieldPicker";

export interface WebhookMappingProps {
  /** Only the lines of what the webhook makes. */
  rows: WebhookRow[];
  isDeal: boolean;
  templates: WebhookTemplates;
  /** Null until a save was tried. */
  problems: WebhookDraftProblems | null;
  /** A line is added, changed or taken out of the draft's. */
  onChange: (update: (rows: WebhookRow[]) => WebhookRow[]) => void;
}
export function useWebhookMappingController({
  rows,
  isDeal,
  templates,
  problems,
  onChange,
}: WebhookMappingProps) {
  const { t } = useTranslation("pipeline");
  const [openRow, setOpenRow] = useState<number | null>(null);
  const customs = rows.filter(
    (row) => row.target && isCustomTarget(row.target),
  );
  const free = nextFreeField(rows);
  const hasTemplates = Boolean(
    templates.list?.some((item) => !item.isArchived && item.fields.length > 0),
  );
  const canAdd =
    free !== null ||
    (hasTemplates && customs.length < PIPELINE_WEBHOOK_LIMITS.customFieldsMax);

  const setRow = (rowId: number, patch: Partial<WebhookRow>) =>
    onChange((current) =>
      current.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row)),
    );
  const addRow = () =>
    onChange((current) => {
      const rowId = Math.max(-1, ...current.map((row) => row.rowId)) + 1;
      return [
        ...current,
        { rowId, key: "", target: free ? { field: free } : null },
      ];
    });

  const errorOf = (row: WebhookRow): string | undefined => {
    if (!problems) return undefined;
    if (problems.targetRowIds.includes(row.rowId)) {
      return t(
        row.target
          ? "webhooks.form.errors.gone"
          : "webhooks.form.errors.target",
      );
    }
    return undefined;
  };
  const keySuggestedFor = (label: string, { rowId }: WebhookRow): string =>
    suggestedKey(
      label,
      rows.filter((row) => row.rowId !== rowId).map((row) => row.key.trim()),
    );
  /** Not typed by the user: empty, or the one the last field suggested. */
  const isOwnKey = (row: WebhookRow): boolean => {
    const { key, target } = row;
    if (key.trim() === "") return true;
    const found =
      target && isCustomTarget(target)
        ? findCustomField(templates.list, target)
        : undefined;
    return (
      found !== undefined && key === keySuggestedFor(found.field.label, row)
    );
  };
  const isArchived = (row: WebhookRow): boolean =>
    Boolean(
      row.target &&
      isCustomTarget(row.target) &&
      findCustomField(templates.list, row.target)?.template.isArchived,
    );
  return {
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
  };
}
