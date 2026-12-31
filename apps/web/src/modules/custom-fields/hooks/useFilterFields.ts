import { useMemo } from "react";
import { useFeature } from "@/core/access/FeatureContext";
import { useTranslation } from "react-i18next";
import {
  CONTACT_FILTER_FIELDS,
  CONTACT_SOURCES,
  DEAL_FILTER_FIELDS,
  DEAL_STATUSES,
  FILTER_FIELD_TYPES,
  type FieldConditionDTO,
} from "@kacto/shared-types";
import { useCustomFieldTemplatesQuery } from "@/modules/custom-fields/application/queries/useCustomFieldTemplates";
import type {
  CustomField,
  RecordKind,
} from "@/modules/custom-fields/domain/entities/CustomField";
import { normalize } from "@/modules/custom-fields/utils/templateSearch";

export interface FilterChoice extends Pick<
  CustomField,
  "type" | "options" | "label"
> {
  kind: RecordKind;
  field: FieldConditionDTO["field"];
  group: string;
  search: string;
}

export const fieldKey = ({
  kind,
  field,
}: Pick<FieldConditionDTO, "kind" | "field">) =>
  `${kind}:${typeof field === "string" ? field : field.id}`;

export type StageOption = { id: string; name: string };

export function useFilterFields(
  kind: RecordKind,
  stages?: readonly StageOption[],
) {
  const { t } = useTranslation("customFields");
  const canReadRelated = useFeature(
    kind === "contact" ? "PIPELINE" : "CONTACTS",
  );
  const query = useCustomFieldTemplatesQuery({ isFresh: true });
  const choices = useMemo(() => {
    const groupChoices = (source: RecordKind) => {
      // On the board, stages come from the current pipeline. In contacts,
      // searching by name works across pipelines without fetching each board.
      const keys =
        source === "contact"
          ? CONTACT_FILTER_FIELDS
          : DEAL_FILTER_FIELDS.filter((key) => {
              if (key === "stageId") return Boolean(stages?.length);
              if (key === "stageName") return !stages?.length;
              return key !== "pipelineName" || kind === "contact";
            });
      const standard = keys.map((field): FilterChoice => {
        const label = t(`filter.standard.${field}`);
        const group = t("filter.defaultGroup");
        const option = (id: string, name: string) => ({
          id,
          label: name,
          isArchived: false,
        });
        const options =
          field === "status"
            ? DEAL_STATUSES.map((id) =>
                option(id, t(`pipeline:deals.status.menu.${id}`)),
              )
            : field === "source"
              ? CONTACT_SOURCES.map((id) =>
                  option(id, t(`contacts:source.${id}`)),
                )
              : field === "stageId"
                ? (stages ?? []).map(({ id, name }) => option(id, name))
                : [];
        return {
          kind: source,
          field,
          label,
          group,
          type: FILTER_FIELD_TYPES[field],
          options,
          search: normalize(label),
        };
      });
      // "Applies to" controls automatic links only. Either kind can be linked manually.
      const custom = (query.data ?? []).flatMap((template) =>
        template.isArchived
          ? []
          : template.fields.map(
              ({ id, type, options, label }): FilterChoice => ({
                kind: source,
                field: { id, type },
                type,
                label,
                options,
                group: template.name,
                search: normalize(`${label} ${template.name}`),
              }),
            ),
      );
      return [...standard, ...custom];
    };
    const own = groupChoices(kind);
    return canReadRelated
      ? [...own, ...groupChoices(kind === "contact" ? "deal" : "contact")]
      : own;
  }, [kind, canReadRelated, query.data, stages, t]);
  const byKey = useMemo(
    () => new Map(choices.map((choice) => [fieldKey(choice), choice])),
    [choices],
  );
  return { choices, byKey, query };
}
