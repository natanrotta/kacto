import { useCallback, useId, useMemo, useState } from "react";

import { useTranslation } from "react-i18next";

import type { TagWithCount } from "@/modules/contacts";
import { useCustomFieldTemplatesQuery } from "@/modules/custom-fields";
import type {
  PipelineDetail,
  PipelineGroupWithPipelines,
  PipelineWebhook,
  PipelineWebhookTestResult,
} from "@/modules/pipeline/domain/entities/Pipeline";
import { usePipelineWebhooksQuery } from "@/modules/pipeline/application/queries/usePipelineWebhooks";
import {
  useCreatePipelineWebhookMutation,
  useDeletePipelineWebhookMutation,
  useSetPipelineWebhookActiveMutation,
  useTestPipelineWebhookMutation,
  useUpdatePipelineWebhookMutation,
} from "@/modules/pipeline/application/mutations/usePipelineWebhooksMutations";
import {
  samplePayload,
  type WebhookDraft,
  webhookSaveInput,
} from "@/modules/pipeline/utils/pipelineWebhooks";

import { useNotify } from "@/shared/hooks/useNotify";

/** What the modal shows: the list, one webhook, or its form (`id` null: a
 *  new one). Every form opening has its own number, so it starts again. */
type View =
  | { kind: "list" }
  | { kind: "detail"; id: string }
  | { kind: "form"; id: string | null; opening: number };

export interface PipelineWebhooksModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The origin on the board. Mount one modal per opening (`key`). */
  detail: PipelineDetail;
  /** Every origin, by group: a webhook can be moved to another. */
  groups: PipelineGroupWithPipelines[];
  tags: TagWithCount[];
  /** Whether this person chooses who gets the leads (an ADMIN). */
  canAssign: boolean;
}
export function usePipelineWebhooksModalController({
  isOpen,
  onClose,
  detail,
  groups,
  tags,
  canAssign,
}: PipelineWebhooksModalProps) {
  const { t } = useTranslation("pipeline");
  const { showSuccess, showError } = useNotify();
  const formId = useId();
  const pipelineId = detail.pipeline.id;
  const query = usePipelineWebhooksQuery(pipelineId);

  const create = useCreatePipelineWebhookMutation(pipelineId);
  const update = useUpdatePipelineWebhookMutation(pipelineId);
  const setActive = useSetPipelineWebhookActiveMutation(pipelineId);
  const remove = useDeletePipelineWebhookMutation(pipelineId);
  const test = useTestPipelineWebhookMutation();
  const [view, setView] = useState<View>({ kind: "list" });
  const [pendingDelete, setPendingDelete] = useState<PipelineWebhook | null>(
    null,
  );
  const [tested, setTested] = useState<{
    id: string;
    result: PipelineWebhookTestResult;
  } | null>(null);
  // "há 42 min" is counted from when the modal opened.
  const [now] = useState(() => Date.now());
  const tagsById = useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag])),
    [tags],
  );

  const webhooks = query.data;
  const current =
    view.kind === "list"
      ? undefined
      : webhooks?.find((webhook) => webhook.id === view.id);
  // Keep labels of already mapped archived templates while editing.
  const include = [
    ...new Set(
      current?.fields.flatMap((line) =>
        "templateId" in line ? [line.templateId] : [],
      ) ?? [],
    ),
  ].sort();
  const customTemplates = useCustomFieldTemplatesQuery({
    isFresh: true,
    include,
    enabled: view.kind !== "list",
  });
  // A webhook gone (deleted, moved) leaves its view for the list.
  const shown: View =
    view.kind !== "list" && view.id !== null && webhooks && !current
      ? { kind: "list" }
      : view;

  const toggle = useCallback(
    (webhook: PipelineWebhook, isActive: boolean) =>
      setActive.mutate(
        { id: webhook.id, isActive },
        {
          onSuccess: () =>
            showSuccess(
              t(isActive ? "webhooks.activated" : "webhooks.pausedDone"),
            ),
        },
      ),
    [setActive, showSuccess, t],
  );
  const openDetail = useCallback(
    (id: string) => setView({ kind: "detail", id }),
    [],
  );
  const openForm = (id: string | null) =>
    setView((previous) => ({
      kind: "form",
      id,
      opening: (previous.kind === "form" ? previous.opening : 0) + 1,
    }));

  const save = (draft: WebhookDraft, stageId: string | null) => {
    if (shown.kind !== "form") return;
    const editingId = shown.id;
    const onError = (error: unknown) => showError(error);
    if (editingId === null) {
      create.mutate(webhookSaveInput(draft, stageId), {
        onSuccess: (webhook) => {
          showSuccess(t("webhooks.form.created"));
          setView({ kind: "detail", id: webhook.id });
        },
        onError,
      });
      return;
    }
    update.mutate(
      { id: editingId, input: webhookSaveInput(draft, stageId, pipelineId) },
      {
        onSuccess: (webhook) => {
          if (webhook.pipelineId === pipelineId) {
            showSuccess(t("webhooks.form.saved"));
            setView({ kind: "detail", id: webhook.id });
            return;
          }
          const group = groups.find((item) =>
            item.pipelines.some(({ id }) => id === webhook.pipelineId),
          );
          const origin = group?.pipelines.find(
            ({ id }) => id === webhook.pipelineId,
          );
          showSuccess(
            t("webhooks.form.moved", {
              place: [group?.name, origin?.name].filter(Boolean).join(" › "),
            }),
          );
          setView({ kind: "list" });
        },
        onError,
      },
    );
  };

  const runTest = () => {
    if (!current) return;
    const id = current.id;
    test.mutate(
      { id, payload: samplePayload(current.fields, customTemplates.data) },
      { onSuccess: (result) => setTested({ id, result }) },
    );
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    remove.mutate(pendingDelete.id, {
      onSuccess: () => {
        showSuccess(t("webhooks.delete.done"));
        setView({ kind: "list" });
      },
      onSettled: () => setPendingDelete(null),
    });
  };
  return {
    isOpen,
    onClose,
    detail,
    groups,
    tags,
    canAssign,
    t,
    formId,
    pipelineId,
    query,
    customTemplates,
    create,
    update,
    remove,
    test,
    setView,
    pendingDelete,
    setPendingDelete,
    tested,
    setTested,
    now,
    tagsById,
    webhooks,
    current,
    shown,
    toggle,
    openDetail,
    openForm,
    save,
    runTest,
    confirmDelete,
  };
}
