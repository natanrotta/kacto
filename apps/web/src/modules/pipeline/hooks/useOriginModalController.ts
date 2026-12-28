import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";

import type {
  Pipeline,
  PipelineGroup,
} from "@/modules/pipeline/domain/entities/Pipeline";
import {
  useCreatePipelineMutation,
  useUpdatePipelineMutation,
} from "@/modules/pipeline/application/mutations/usePipelineMutations";
import { pipelineErrorKey } from "@/modules/pipeline/utils/pipelineErrors";

import { useNotify } from "@/shared/hooks/useNotify";

export interface OriginModalProps {
  isOpen: boolean;
  onClose: () => void;
  groups: PipelineGroup[];
  /** The origin to edit; none makes a new one. Mount one modal per opening
   *  (`key`): the form starts from it. */
  origin?: Pipeline | null;
  /** The group a new origin starts in (the "+" of a group). */
  initialGroupId?: string;
  /** The origin made, after the modal closes. */
  onCreated?: (id: string) => void;
}
export function useOriginModalController({
  isOpen,
  onClose,
  groups,
  origin = null,
  initialGroupId,
  onCreated,
}: OriginModalProps) {
  const { t } = useTranslation("pipeline");
  const { showError } = useNotify();
  const [name, setName] = useState(origin?.name ?? "");
  const [groupId, setGroupId] = useState(
    origin?.groupId ?? initialGroupId ?? groups[0]?.id ?? "",
  );
  const [error, setError] = useState<string | null>(null);
  const create = useCreatePipelineMutation();
  const update = useUpdatePipelineMutation();
  const trimmed = name.trim();
  const groupName = groups.find((group) => group.id === groupId)?.name ?? "";

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!trimmed) return setError(t("errors.nameRequired"));
    const onError = (failure: unknown) => {
      const key = pipelineErrorKey(failure);
      if (key) setError(t(key));
      else showError(failure);
    };
    const input = { name: trimmed, ...(groupId ? { groupId } : {}) };
    if (origin) {
      update.mutate({ id: origin.id, input }, { onSuccess: onClose, onError });
    } else {
      create.mutate(input, {
        onSuccess: (detail) => {
          onClose();
          onCreated?.(detail.pipeline.id);
        },
        onError,
      });
    }
  };
  return {
    isOpen,
    onClose,
    groups,
    origin,
    t,
    name,
    setName,
    groupId,
    setGroupId,
    error,
    setError,
    create,
    update,
    trimmed,
    groupName,
    handleSubmit,
  };
}
