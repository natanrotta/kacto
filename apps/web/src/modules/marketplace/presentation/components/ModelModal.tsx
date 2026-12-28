import { useEffect, useRef, useState } from "react";
import { Button, Skeleton, Stack, Text } from "@chakra-ui/react";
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
  useUninstallMarketplaceModel,
} from "@/modules/marketplace/application/query/useMarketplace";
import type {
  MarketplaceModel,
  MarketplacePart,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import {
  ownPartOf,
  useModelChoices,
} from "@/modules/marketplace/presentation/hooks/useModelChoices";
import { emailShapeOf } from "@/modules/marketplace/presentation/utils/emailShape";
import { partPath } from "@/modules/marketplace/presentation/utils/partPath";
import { usePipelineGroups } from "@/modules/pipeline";
import {
  FiArrowLeft,
  FiCheck,
  FiDownload,
  FiEye,
  FiSearch,
  FiSend,
  FiUnlink,
} from "@/shared/components/icons";
import { AppModal } from "@/shared/components/ui/AppModal";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import { useNotify } from "@/shared/hooks/useNotify";
import { InstallationConfetti } from "./InstallationConfetti";
import { ModelIcon } from "./ModelIcon";
import { ModelParts } from "./ModelParts";
import { ModelPreview } from "./ModelPreview";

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
  configure: boolean;
  lastApplied?: MarketplaceModel["lastApplied"];
  onClose: () => void;
}

/**
 * A model before it is applied: each piece, whether the account already has
 * it, and what the user decides about it. Once applied, the same list says
 * what was created. Mount it by key: every opening is an intent of its own.
 */
export function ModelModal({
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
  const query = useMarketplaceModel(modelKey);
  const apply = useApplyMarketplaceModel(modelKey);
  const uninstall = useUninstallMarketplaceModel(modelKey);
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
  const groups = usePipelineGroups(needsGroup);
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
  const action = applied
    ? isSeries
      ? {
          primaryActionLabel: t("modal.seeEmails"),
          onPrimaryAction: () => navigate(emailTemplatesPath),
        }
      : seeActions[0]
    : !query.isSuccess
      ? undefined
      : installed
        ? {
            primaryActionLabel: t("uninstall.action"),
            primaryActionIcon: <FiUnlink />,
            onPrimaryAction: () => setConfirming(true),
          }
        : !configuring
          ? {
              primaryActionLabel: t(
                reviewing ? "modal.backToSetup" : "card.install",
              ),
              primaryActionIcon: reviewing ? <FiArrowLeft /> : <FiDownload />,
              onPrimaryAction: () => setStep("setup"),
            }
          : {
              primaryActionLabel: t("modal.apply"),
              primaryActionIcon: <FiCheck />,
              onPrimaryAction: submit,
              isPrimaryDisabled: !isReady,
              isPrimaryLoading: apply.isPending,
            };
  const newCampaignId =
    applied && canCreateCampaign && own?.type === "email" ? own.id : undefined;

  const status =
    applied || installed
      ? t("card.installed")
      : configuring
        ? t("modal.setup")
        : t("modal.preview");

  return (
    <AppModal
      isOpen
      onClose={onClose}
      isLocked={apply.isPending || uninstall.isPending}
      title={model?.name ?? t("modal.title")}
      titleIcon={model ? <ModelIcon kind={model.kind} /> : undefined}
      description={
        model
          ? [t(`types.${model.kind}`), t(`areas.${model.area}`), status].join(
              " · ",
            )
          : undefined
      }
      size={installed ? "md" : "lg"}
      maxW={configuring || installed ? "680px" : "860px"}
      scrollBehavior="inside"
      submitOnEnter={configuring && own !== undefined && !applied}
      cancelActionLabel={t(canPreview ? "card.preview" : "modal.close")}
      cancelActionIcon={canPreview ? <FiEye /> : undefined}
      onCancelAction={canPreview ? () => setStep("preview") : undefined}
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
        ) : canPreview ? (
          <Text
            fontSize="sm"
            color="text.muted"
            aria-live="polite"
            hideBelow="sm"
          >
            {t("modal.selected", { count: parts.filter(choices.isIn).length })}
          </Text>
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
      ) : !applied && !configuring && query.data ? (
        <ModelPreview
          detail={query.data}
          lastApplied={lastApplied}
          selection={
            reviewing
              ? {
                  choices,
                  group:
                    needsGroup && groups.isSuccess ? groupLabel : undefined,
                }
              : undefined
          }
        />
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
      {applied && <InstallationConfetti />}
      {confirming && installed && (
        <ConfirmDialog
          isOpen
          isDanger={false}
          title={t("uninstall.title", { name: model?.name })}
          description={t("uninstall.description")}
          confirmLabel={t("uninstall.action")}
          isLoading={uninstall.isPending}
          onClose={() => {
            if (!uninstall.isPending) setConfirming(false);
          }}
          onConfirm={() =>
            uninstall.mutate(undefined, {
              onSuccess: () => {
                showSuccess(t("uninstall.done"));
                onClose();
              },
            })
          }
        />
      )}
    </AppModal>
  );
}
