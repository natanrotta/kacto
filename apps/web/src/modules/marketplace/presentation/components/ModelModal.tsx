import { useEffect, useRef, useState } from "react";
import { Button, Skeleton, Stack } from "@chakra-ui/react";
import { ErrorCodes } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useFeature } from "@/core/access/FeatureContext";
import { AppError } from "@/core/errors/AppError";
import {
  emailTemplatesPath,
  newCampaignPath,
  useCanCreateCampaign,
} from "@/modules/email-marketing";
import {
  isNameTaken,
  useApplyMarketplaceModel,
  useMarketplaceModel,
} from "@/modules/marketplace/application/query/useMarketplace";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import {
  ownPartOf,
  useModelChoices,
} from "@/modules/marketplace/presentation/hooks/useModelChoices";
import { emailShapeOf } from "@/modules/marketplace/presentation/utils/emailShape";
import { partPath } from "@/modules/marketplace/presentation/utils/partPath";
import { FiSearch, FiSend } from "@/shared/components/icons";
import { AppModal } from "@/shared/components/ui/AppModal";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import { useNotify } from "@/shared/hooks/useNotify";
import { ModelParts } from "./ModelParts";

/** Out of the catalog, or of a kind the user cannot create. */
const isGone = (error: unknown) =>
  error instanceof AppError && [403, 404].includes(error.statusCode);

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

interface ModelModalProps {
  modelKey: string;
  onClose: () => void;
}

/**
 * A model before it is applied: each piece, whether the account already has
 * it, and what the user decides about it. Once applied, the same list says
 * what was created. Mount it by key: every opening is an intent of its own.
 */
export function ModelModal({ modelKey, onClose }: ModelModalProps) {
  const { t } = useTranslation("marketplace");
  const navigate = useNavigate();
  const { showSuccess } = useNotify();
  const canSeeContacts = useFeature("CONTACTS");
  const canCreateCampaign = useCanCreateCampaign();
  const query = useMarketplaceModel(modelKey);
  const apply = useApplyMarketplaceModel(modelKey);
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
  const parts: MarketplacePart[] = applied?.parts ?? query.data?.parts ?? [];
  const own = ownPartOf(model, parts);

  const submit = () => {
    if (Object.keys(choices.reachErrors).length > 0) {
      setShowsErrors(true);
      return;
    }
    apply.mutate(choices.input, {
      onSuccess: (done) =>
        showSuccess(
          t(
            done.parts.some(({ isNew }) => isNew)
              ? "modal.done"
              : "modal.nothingNew",
          ),
        ),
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
  const action = applied
    ? isSeries
      ? {
          primaryActionLabel: t("modal.seeEmails"),
          onPrimaryAction: () => navigate(emailTemplatesPath),
        }
      : seeActions[0]
    : {
        primaryActionLabel: t("modal.apply"),
        onPrimaryAction: submit,
        isPrimaryDisabled: !choices.canApply,
        isPrimaryLoading: apply.isPending,
      };
  const newCampaignId =
    applied && canCreateCampaign && own?.type === "email" ? own.id : undefined;

  return (
    <AppModal
      isOpen
      onClose={onClose}
      isLocked={apply.isPending}
      title={model?.name ?? t("modal.title")}
      description={model?.description}
      size={own || isSeries || model?.kind === "kits" ? "lg" : "md"}
      scrollBehavior="inside"
      submitOnEnter={own !== undefined && !applied}
      cancelActionLabel={applied ? t("modal.close") : undefined}
      footerLeft={
        newCampaignId ? (
          <Button
            variant="outline"
            onClick={() => navigate(newCampaignPath(newCampaignId))}
            data-cy="marketplace-new-campaign"
          >
            <FiSend />
            {t("modal.newCampaign")}
          </Button>
        ) : undefined
      }
      {...action}
    >
      {!applied && isGone(query.error) ? (
        <EmptyState
          icon={FiSearch}
          size="sm"
          title={t("notFound.title")}
          description={t("notFound.description")}
        />
      ) : !applied && query.isError ? (
        <RetryNotice
          title={t("loadError.title")}
          description={t("loadError.description")}
          retryLabel={t("loadError.retry")}
          onRetry={() => void query.refetch()}
        />
      ) : !applied && query.isPending ? (
        <Stack gap="3" aria-hidden data-cy="marketplace-model-skeleton">
          <Skeleton h="6" />
          <Skeleton h="6" />
          <Skeleton h="6" />
        </Stack>
      ) : (
        <ModelParts
          model={model}
          parts={parts}
          own={own}
          fieldRoom={fieldRoom}
          agentRoom={agentRoom}
          showsErrors={showsErrors}
          isApplied={applied !== undefined}
          isPending={apply.isPending}
          choices={choices}
          nameRef={nameRef}
          hasTakenName={hasTakenName}
          onNameChange={(name) => {
            choices.setName(name);
            setTakenName(false);
          }}
        />
      )}
    </AppModal>
  );
}
