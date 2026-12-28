import { useMemo, useState } from "react";

import { useTranslation } from "react-i18next";

import { type Contact, type TagWithCount } from "@/modules/contacts";
import { useNewRecordFields } from "@/modules/custom-fields";
import type {
  DealStatus,
  LostReason,
  PipelineDetail,
  PipelineGroupWithPipelines,
} from "@/modules/pipeline/domain/entities/Pipeline";
import { usePipelineDetailQuery } from "@/modules/pipeline/application/queries/usePipeline";
import { useCreateDealMutation } from "@/modules/pipeline/application/mutations/usePipelineDealsMutations";

import { useNotify } from "@/shared/hooks/useNotify";

export interface DealCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The origin on the board, the one it goes in unless another is picked.
   *  Mount one modal per opening (`key`). */
  detail: PipelineDetail;
  /** Every origin, by group, to pick another one. */
  groups?: PipelineGroupWithPipelines[];
  /** The stage picked first ("+" of a column); Base when none. */
  initialStageId?: string;
  tags: TagWithCount[];
}
export function useDealCreateModalController({
  isOpen,
  onClose,
  detail,
  groups = [],
  initialStageId,
  tags,
}: DealCreateModalProps) {
  const { t } = useTranslation("pipeline");
  const { showSuccess, showError } = useNotify();
  const [originId, setOriginId] = useState(detail.pipeline.id);
  const isHome = originId === detail.pipeline.id;
  const other = usePipelineDetailQuery(isHome ? undefined : originId);
  const origin = isHome ? detail : other.data;
  const openStages = useMemo(
    () => origin?.stages.filter((stage) => stage.kind !== "EXIT") ?? [],
    [origin],
  );
  const [contact, setContact] = useState<Contact | null>(null);
  const [chosenStage, setChosenStage] = useState(initialStageId);
  // A stage of another origin is not offered: its first one then.
  const stage =
    openStages.find((item) => item.id === chosenStage) ?? openStages[0];
  const [status, setStatus] = useState<DealStatus>("OPEN");
  const [lostReason, setLostReason] = useState<LostReason | null>(null);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [valueCents, setValueCents] = useState<number | null>(null);
  const [showRequired, setShowRequired] = useState(false);
  const [openField, setOpenField] = useState<"origin" | "stage" | null>(null);
  const create = useCreateDealMutation(originId);
  const newFields = useNewRecordFields("deal", isOpen);

  const contactTagIds = useMemo(
    () => new Set(contact?.tags.map((tag) => tag.id) ?? []),
    [contact],
  );

  const submit = () => {
    // Both say what is missing at once.
    const customFields = newFields.read();
    if (!contact) setShowRequired(true);
    if (!contact || !stage || customFields === "invalid") return;
    create.mutate(
      {
        contactId: contact.id,
        stageId: stage.id,
        status,
        ...(status === "LOST" && lostReason
          ? { lostReasonId: lostReason.id }
          : {}),
        tagIds: tagIds.filter((id) => !contactTagIds.has(id)),
        ...(valueCents !== null ? { valueCents } : {}),
        ...(customFields ? { customFields } : {}),
      },
      {
        onSuccess: () => {
          onClose();
          showSuccess(t("deals.create.done"));
        },
        onError: (error) => showError(error),
      },
    );
  };

  const groupOf = groups.find((group) =>
    group.pipelines.some(({ id }) => id === originId),
  );
  const originName =
    origin?.pipeline.name ??
    groupOf?.pipelines.find(({ id }) => id === originId)?.name ??
    "";
  const originGroup = origin?.group ?? groupOf;
  return {
    isOpen,
    onClose,
    groups,
    tags,
    t,
    originId,
    setOriginId,
    openStages,
    contact,
    setContact,
    setChosenStage,
    stage,
    status,
    setStatus,
    lostReason,
    setLostReason,
    tagIds,
    setTagIds,
    valueCents,
    setValueCents,
    showRequired,
    setShowRequired,
    openField,
    setOpenField,
    create,
    newFields,
    contactTagIds,
    submit,
    originName,
    originGroup,
  };
}
