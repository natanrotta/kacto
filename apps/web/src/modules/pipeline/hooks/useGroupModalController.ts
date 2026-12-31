import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";
import { type TagColor } from "@kacto/shared-types";

import {
  DEFAULT_GROUP_COLOR,
  DEFAULT_GROUP_EMOJI,
  type PipelineGroup,
} from "@/modules/pipeline/domain/entities/Pipeline";

import {
  useCreatePipelineGroupMutation,
  useUpdatePipelineGroupMutation,
} from "@/modules/pipeline/application/mutations/usePipelineMutations";
import { pipelineErrorKey } from "@/modules/pipeline/utils/pipelineErrors";

import { useNotify } from "@/shared/hooks/useNotify";

export interface GroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The group to edit; none makes a new one. Mount one modal per opening
   *  (`key`): the form starts from it. */
  group?: PipelineGroup | null;
}
export function useGroupModalController({
  isOpen,
  onClose,
  group = null,
}: GroupModalProps) {
  const { t } = useTranslation("pipeline");
  const { showError } = useNotify();
  const [name, setName] = useState(group?.name ?? "");
  const [color, setColor] = useState<TagColor>(
    group?.color ?? DEFAULT_GROUP_COLOR,
  );
  const [emoji, setEmoji] = useState(group?.emoji ?? DEFAULT_GROUP_EMOJI);
  const [error, setError] = useState<string | null>(null);
  const create = useCreatePipelineGroupMutation();
  const update = useUpdatePipelineGroupMutation();
  const trimmed = name.trim();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!trimmed) return setError(t("errors.nameRequired"));
    const callbacks = {
      onSuccess: onClose,
      onError: (failure: unknown) => {
        const key = pipelineErrorKey(failure);
        if (key) setError(t(key));
        else showError(failure);
      },
    };
    const input = { name: trimmed, color, emoji };
    if (group) update.mutate({ id: group.id, input }, callbacks);
    else create.mutate(input, callbacks);
  };
  return {
    isOpen,
    onClose,
    group,
    t,
    name,
    setName,
    color,
    setColor,
    emoji,
    setEmoji,
    error,
    setError,
    create,
    update,
    trimmed,
    handleSubmit,
  };
}
