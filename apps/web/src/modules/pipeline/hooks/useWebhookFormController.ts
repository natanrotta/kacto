import { type FormEvent, useMemo, useState } from "react";

import { useTranslation } from "react-i18next";

import { type TagWithCount } from "@/modules/contacts";
import type {
  PipelineDetail,
  PipelineGroupWithPipelines,
} from "@/modules/pipeline/domain/entities/Pipeline";
import { usePipelineDetailQuery } from "@/modules/pipeline/application/queries/usePipeline";
import {
  defaultStageId,
  hasProblems,
  type WebhookDraft,
  webhookDraftProblems,
} from "@/modules/pipeline/utils/pipelineWebhooks";

import type { WebhookTemplates } from "@/modules/pipeline/components/WebhookFieldPicker";

export interface WebhookFormProps {
  /** The `<form id>` the modal's primary button submits. */
  formId: string;
  isEditing: boolean;
  initial: WebhookDraft;
  /** The origin on the board: its stages are known already. */
  detail: PipelineDetail;
  groups: PipelineGroupWithPipelines[];
  tags: TagWithCount[];
  templates: WebhookTemplates;
  /** A draft with no problem, and the stage its deals enter. */
  onSubmit: (draft: WebhookDraft, stageId: string | null) => void;
}
export function useWebhookFormController({
  formId,
  isEditing,
  initial,
  detail,
  groups,
  tags,
  templates,
  onSubmit,
}: WebhookFormProps) {
  const { t } = useTranslation("pipeline");
  const [draft, setDraft] = useState(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [openPicker, setOpenPicker] = useState<string | null>(null);
  const isHome = draft.pipelineId === detail.pipeline.id;
  const other = usePipelineDetailQuery(isHome ? undefined : draft.pipelineId);
  const origin = isHome ? detail : other.data;
  const openStages = useMemo(
    () => origin?.stages.filter((stage) => stage.kind !== "EXIT") ?? [],
    [origin],
  );
  // A stage of another origin (or one deleted) is not offered: the origin's
  // first after Base then.
  const stage =
    openStages.find((item) => item.id === draft.stageId) ??
    openStages.find((item) => item.id === defaultStageId(openStages));
  const isDeal = draft.mode === "CONTACT_AND_DEAL";
  const problems = webhookDraftProblems(
    draft,
    stage?.id ?? null,
    templates.list,
  );
  const tagsById = useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag])),
    [tags],
  );

  const set = <K extends keyof WebhookDraft>(key: K, value: WebhookDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Kept on: a save the server refuses may flag a line too.
    setShowErrors(true);
    if (hasProblems(problems)) return;
    onSubmit(draft, isDeal ? (stage?.id ?? null) : null);
  };

  const groupOf = groups.find((group) =>
    group.pipelines.some(({ id }) => id === draft.pipelineId),
  );
  const pipelineName =
    origin?.pipeline.name ??
    groupOf?.pipelines.find(({ id }) => id === draft.pipelineId)?.name ??
    "";
  const groupName = origin?.group.name ?? groupOf?.name ?? "";
  const tagList = (ids: string[]) =>
    ids
      .map((id) => tagsById.get(id)?.label)
      .filter((label): label is string => Boolean(label))
      .join(", ");
  const withTags = (ids: string[]) => {
    const list = tagList(ids);
    return list ? t("webhooks.form.summary.with", { tags: list }) : "";
  };
  const summary = isDeal
    ? t("webhooks.form.summary.deal", {
        tags: withTags(draft.contactTagIds),
        place: [groupName, pipelineName, stage?.name ?? ""]
          .filter(Boolean)
          .join(" › "),
        dealTags: withTags(draft.dealTagIds),
      })
    : t("webhooks.form.summary.contact", {
        tags: withTags(draft.contactTagIds),
      });
  return {
    formId,
    isEditing,
    groups,
    tags,
    templates,
    t,
    draft,
    setDraft,
    showErrors,
    openPicker,
    setOpenPicker,
    openStages,
    stage,
    isDeal,
    problems,
    set,
    submit,
    pipelineName,
    groupName,
    summary,
  };
}
