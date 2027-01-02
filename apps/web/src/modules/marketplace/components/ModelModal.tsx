import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { Button, Skeleton, Stack, Text } from "@chakra-ui/react";

import { AppError } from "@/core/errors/AppError";
import { emailTemplatesPath, newCampaignPath } from "@/modules/email-marketing";

import {
  FiArrowLeft,
  FiCheck,
  FiDownload,
  FiEye,
  FiSearch,
  FiSend,
  FiUnlink,
} from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";

import { InstallationConfetti } from "@/modules/marketplace/components/InstallationConfetti";
import { ModelIcon } from "@/modules/marketplace/components/ModelIcon";
import { PipelineGroupField } from "./PipelineGroupField";
import { ModelParts } from "@/modules/marketplace/components/ModelParts";
import { ModelPreview } from "@/modules/marketplace/components/ModelPreview";
import { useModelModalController } from "@/modules/marketplace/hooks/useModelModalController";
import type { ModelModalProps } from "@/modules/marketplace/hooks/useModelModalController";

/** Out of the catalog, or of a kind the user cannot create. */
const isGone = (error: unknown) =>
  error instanceof AppError && [403, 404].includes(error.statusCode);

/**
 * A model before it is applied: each piece, whether the account already has
 * it, and what the user decides about it. Once applied, the same list says
 * what was created. Mount it by key: every opening is an intent of its own.
 */
export function ModelModal(props: ModelModalProps) {
  const {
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
    groupField,
    isReady,
    submit,
    seeActions,
    isSeries,
  } = useModelModalController(props);
  const phase = useLoadingPhase(!applied && query.isPending);

  const action = applied
    ? isSeries
      ? {
          primaryActionLabel: t("modal.seeEmails"),
          onPrimaryAction: () => navigate(emailTemplatesPath),
        }
      : seeActions[0]
    : phase !== "ready" || !query.isSuccess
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
      isLocked={apply.isPending || uninstall.isPending || groupField.isCreating}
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
      {phase !== "ready" ? (
        <DelayedSkeleton phase={phase}>
          <Stack gap="3" aria-hidden data-cy="marketplace-model-skeleton">
            <Skeleton h="6" />
            <Skeleton h="6" />
            <Skeleton h="6" />
          </Stack>
        </DelayedSkeleton>
      ) : !applied && isGone(query.error) ? (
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
      ) : !applied && !configuring && query.data ? (
        <ModelPreview
          detail={query.data}
          lastApplied={lastApplied}
          selection={
            reviewing
              ? {
                  choices,
                  group:
                    needsGroup && groupField.ready
                      ? groupField.label
                      : undefined,
                }
              : undefined
          }
        />
      ) : (
        <ModelParts
          groupField={
            needsGroup ? <PipelineGroupField {...groupField} /> : null
          }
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
