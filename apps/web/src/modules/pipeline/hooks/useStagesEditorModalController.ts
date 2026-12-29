import { useState } from "react";

import { useTranslation } from "react-i18next";
import { type TagColor } from "@kacto/shared-types";

import type { PipelineDetail } from "@/modules/pipeline/domain/entities/Pipeline";
import { useSavePipelineStagesMutation } from "@/modules/pipeline/application/mutations/usePipelineMutations";
import {
  addStageAfter,
  canAddStage,
  type DraftStage,
  draftFrom,
  removeStage,
  toSaveInput,
} from "@/modules/pipeline/utils/stagesDraft";

import { useNotify } from "@/shared/hooks/useNotify";

const NEW_STAGE_COLOR: TagColor = "blue";

export interface StagesEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The origin as the board has it. Mount one modal per opening (`key`):
   *  the editor starts from it. */
  detail: PipelineDetail;
}
export function useStagesEditorModalController({
  isOpen,
  onClose,
  detail,
}: StagesEditorModalProps) {
  const { t } = useTranslation("pipeline");
  const { showError, showSuccess } = useNotify();
  const [draft, setDraft] = useState<DraftStage[]>(() =>
    draftFrom(detail.stages),
  );
  const [pendingRemove, setPendingRemove] = useState<DraftStage | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  /** The stage just added: it comes in animated and gets the focus. */
  const [added, setAdded] = useState<string | null>(null);
  const save = useSavePipelineStagesMutation();
  const entry = detail.stages.find((stage) => stage.kind === "ENTRY");
  const exit = detail.stages.find((stage) => stage.kind === "EXIT");
  const isFull = !canAddStage(draft);
  const isDirty =
    JSON.stringify(toSaveInput(draft)) !==
    JSON.stringify(toSaveInput(draftFrom(detail.stages)));

  const close = () => {
    if (isDirty && !save.isPending) setConfirmDiscard(true);
    else onClose();
  };

  const add = (index: number) => {
    const next = addStageAfter(draft, index, {
      name: t("stages.newName"),
      color: NEW_STAGE_COLOR,
    });
    setDraft(next);
    setAdded(next === draft ? null : (next[index + 1]?.key ?? null));
  };

  const remove = (stage: DraftStage) => {
    if (stage.dealCount > 0) setPendingRemove(stage);
    else setDraft((current) => removeStage(current, stage.key));
  };

  const submit = () =>
    save.mutate(
      { id: detail.pipeline.id, input: { stages: toSaveInput(draft) } },
      {
        onSuccess: () => {
          onClose();
          showSuccess(t("stages.saved"));
        },
        onError: (error) => showError(error),
      },
    );
  return {
    isOpen,
    onClose,
    detail,
    t,
    draft,
    setDraft,
    pendingRemove,
    setPendingRemove,
    confirmDiscard,
    setConfirmDiscard,
    added,
    save,
    entry,
    exit,
    isFull,
    close,
    add,
    remove,
    submit,
  };
}
