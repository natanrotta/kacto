import { TAG_COLORS, type CardAnswerDTO } from "@kacto/shared-types";
import type { CustomFieldValue } from "@kacto/shared-types";
import type { FilterChoice } from "@/modules/custom-fields";
import type { DealCard } from "../domain/entities/Pipeline";

export function toggleCardField(fields: readonly string[], key: string) {
  if (fields.includes(key)) return fields.filter((item) => item !== key);
  // The default single line falls back to the phone for contacts without email.
  const conflicts =
    key === "contactLine"
      ? ["phone", "email"]
      : key === "phone" || key === "email"
        ? ["contactLine"]
        : [];
  return [...fields.filter((item) => !conflicts.includes(item)), key];
}

function sampleValue(field: FilterChoice, example: string): CustomFieldValue {
  switch (field.type) {
    case "NUMBER":
      return 42;
    case "MONETARY":
      return 125000;
    case "PHONE":
      return "+5511999990000";
    case "DATE":
      return "2026-05-15";
    case "HOUR":
      return "14:30";
    case "OPTION":
    case "MULTI_OPTION": {
      const option = field.options.find((o) => !o.isArchived)?.id ?? example;
      return field.type === "OPTION" ? option : [option];
    }
    default:
      return example;
  }
}

export function sampleCard(
  {
    fields,
    byKey,
  }: { fields: readonly string[]; byKey: ReadonlyMap<string, FilterChoice> },
  now: number,
  example: string,
  tag: string,
): DealCard {
  const cardValues: Record<string, CardAnswerDTO> = {};
  for (const key of fields) {
    const field = byKey.get(key);
    if (field)
      cardValues[key] = {
        label: field.label,
        type: field.type,
        options: field.options,
        value: sampleValue(field, example),
      };
  }
  return {
    id: "sample",
    pipelineId: "",
    stageId: "",
    status: "OPEN",
    stageEnteredAt: new Date(now - 2 * 86400000).toISOString(),
    createdAt: new Date(now - 7 * 86400000).toISOString(),
    lostReason: null,
    closedAt: null,
    valueCents: 245000,
    contact: {
      id: "sample",
      name: "Marina Costa",
      email: "marina@example.com",
      phone: "+5511999990000",
      avatarRef: "avatar-07",
    },
    contactTags: [{ id: "a", label: "VIP", color: TAG_COLORS[2] }],
    dealTags: [{ id: "b", label: tag, color: TAG_COLORS[4] }],
    assignee: {
      type: "user",
      id: "sample",
      name: "Marina",
      avatarRef: "user-01",
    },
    cardValues,
  };
}
