import { useEffect, useRef, useState } from "react";

import { ErrorCodes } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useFeature } from "@/core/access/FeatureContext";
import { AppError } from "@/core/errors/AppError";
import { useCanCreateCampaign } from "@/modules/email-marketing";
import { useMarketplaceModelQuery } from "@/modules/marketplace/application/queries/useMarketplace";
import {
  isNameTaken,
  useApplyMarketplaceModelMutation,
  useUninstallMarketplaceModelMutation,
} from "@/modules/marketplace/application/mutations/useMarketplaceMutations";
import type {
  MarketplaceModel,
  MarketplacePart,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import {
  ownPartOf,
  useModelChoices,
} from "@/modules/marketplace/hooks/useModelChoices";
import { emailShapeOf } from "@/modules/marketplace/utils/emailShape";
import { partPath } from "@/modules/marketplace/utils/partPath";
import { usePipelineGroupsQuery } from "@/modules/pipeline";

import { useNotify } from "@/shared/hooks/useNotify";

const isGroupGone = (error: unknown) =>
  error instanceof AppError &&
  error.code === ErrorCodes.PIPELINE_GROUP_NOT_FOUND;

/** Where the button goes once it is applied, by the first piece it has. */
const SEE_LABELS = [
  ["pipeline", "modal.seePipeline"],
  ["fieldTemplate", "modal.seeFields"],
  ["tag", "modal.seeTags"],
  ["email", "modal.seeEmail"],
  ["agent", "modal.seeAgent"],
] as const satisfies [MarketplacePart["type"], string][];

export interface ModelModalProps {
  modelKey: string;
  configure: boolean;
  lastApplied?: MarketplaceModel["lastApplied"];
  onClose: () => void;
}
export function useModelModalController({
  modelKey,
  configure,
  lastApplied,
  onClose,
}: ModelModalProps) {
  const { t } = useTranslation("marketplace");
  const navigate = useNavigate();
  const { showSuccess } = useNotify();
  const canSeeContacts = useFeature("CONTACTS");
  const canCreateCampaign = useCanCreateCampaign();
  const query = useMarketplaceModelQuery(modelKey);
  const apply = useApplyMarketplaceModelMutation(modelKey);
  const uninstall = useUninstallMarketplaceModelMutation(modelKey);
  const [confirming, setConfirming] = useState(false);
  const installed = !!query.data?.lastInstallation;
  const [step, setStep] = useState<"details" | "preview" | "setup">(
    configure ? "setup" : "details",
  );
  const configuring = !installed && step === "setup";
  const reviewing = !installed && step === "preview";
  const [hasTakenName, setTakenName] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  // The field may be out of sight, above the button that was pressed.
  const isNameRefused = hasTakenName && !apply.isPending;
  useEffect(() => {
    if (isNameRefused) nameRef.current?.focus();
  }, [isNameRefused]);

  const model = query.data?.model;
  const { fieldRoom, agentRoom } = query.data ?? {};
  const choices = useModelChoices({
    model,
    parts: query.data?.parts ?? [],
    fieldRoom,
    agentRoom,
  });
  const [showsErrors, setShowsErrors] = useState(false);
  const applied = apply.data;
  const canPreview = configuring && !applied && query.isSuccess;
  const parts: MarketplacePart[] = applied?.parts ?? query.data?.parts ?? [];
  const own = ownPartOf(model, parts);
  const needsGroup =
    (configuring || reviewing) && !applied && choices.hasPipeline;
  const groups = usePipelineGroupsQuery(needsGroup);
  const group = groups.data?.find(({ id, isDefault }) =>
    choices.groupId ? id === choices.groupId : isDefault,
  );
  const groupLabel = group
    ? `${group.emoji} ${group.name}`
    : choices.groupId
      ? undefined
      : t("pipeline.defaultGroup");
  const isReady = choices.canApply && (!needsGroup || groups.isSuccess);

  const submit = () => {
    if (!isReady || apply.isPending) return;
    if (Object.keys(choices.reachErrors).length > 0) {
      setShowsErrors(true);
      return;
    }
    apply.mutate(choices.input, {
      onError: (error) => {
        setTakenName(isNameTaken(error));
        // The field shows the default group again: the retry goes there.
        if (isGroupGone(error)) choices.setGroupId(undefined);
      },
    });
  };

  const seeActions = SEE_LABELS.flatMap(([type, label]) => {
    const part = applied?.parts.find((each) => each.type === type);
    const path = part && partPath(part);
    return path && (type !== "tag" || canSeeContacts)
      ? [
          {
            primaryActionLabel: t(label),
            onPrimaryAction: () => navigate(path),
          },
        ]
      : [];
  });
  const isSeries = model !== undefined && emailShapeOf(model) === "series";
  return {
    lastApplied,
    onClose,
    t,
    navigate,
    showSuccess,
    canCreateCampaign,
    query,
    apply,
    uninstall,
    confirming,
    setConfirming,
    installed,
    setStep,
    configuring,
    reviewing,
    hasTakenName,
    setTakenName,
    nameRef,
    model,
    fieldRoom,
    agentRoom,
    choices,
    showsErrors,
    applied,
    canPreview,
    parts,
    own,
    needsGroup,
    groups,
    groupLabel,
    isReady,
    submit,
    seeActions,
    isSeries,
  };
}
