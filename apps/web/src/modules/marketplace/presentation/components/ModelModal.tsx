import { useEffect, useRef, useState } from "react";
import { Flex, Skeleton, Stack, Text } from "@chakra-ui/react";
import { ErrorCodes } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { useFeature } from "@/core/access/FeatureContext";
import { AppError } from "@/core/errors/AppError";
import {
  isNameTaken,
  useApplyMarketplaceModel,
  useMarketplaceModel,
} from "@/modules/marketplace/application/query/useMarketplace";
import { pipelinePath } from "@/modules/pipeline";
import { FiSearch } from "@/shared/components/icons";
import { AppModal } from "@/shared/components/ui/AppModal";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import { useNotify } from "@/shared/hooks/useNotify";
import { newIdempotencyKey } from "@/shared/utils/idempotencyKey";
import { PartList } from "./PartList";
import { PartState } from "./PartState";
import { PipelineFields } from "./PipelineFields";
import { StageStrip } from "./StageStrip";

/** Out of the catalog, or of a kind the user cannot create. */
const isGone = (error: unknown) =>
  error instanceof AppError && [403, 404].includes(error.statusCode);

const isGroupGone = (error: unknown) =>
  error instanceof AppError &&
  error.code === ErrorCodes.PIPELINE_GROUP_NOT_FOUND;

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
  const query = useMarketplaceModel(modelKey);
  const apply = useApplyMarketplaceModel(modelKey);
  // A retry after a failure is the same intent: it never applies twice.
  const [requestId] = useState(newIdempotencyKey);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  /** None until the user types: the name the preview suggests. */
  const [typedName, setTypedName] = useState<string>();
  const [hasTakenName, setTakenName] = useState(false);
  const [groupId, setGroupId] = useState<string>();
  const nameRef = useRef<HTMLInputElement>(null);
  // The field may be out of sight, above the button that was pressed.
  const isNameRefused = hasTakenName && !apply.isPending;
  useEffect(() => {
    if (isNameRefused) nameRef.current?.focus();
  }, [isNameRefused]);

  const applied = apply.data;
  const parts = applied?.parts ?? query.data?.parts ?? [];
  const pipeline = parts.find((part) => part.type === "pipeline");
  const pipelineName = typedName ?? pipeline?.label ?? "";
  const hasNothing =
    parts.every(({ key }) => skipped.has(key)) ||
    (pipeline !== undefined && !pipelineName.trim());
  const model = query.data?.model;

  const toggle = (key: string, isChosen: boolean) =>
    setSkipped((current) => {
      const next = new Set(current);
      if (isChosen) next.delete(key);
      else next.add(key);
      return next;
    });
  const submit = () =>
    apply.mutate(
      {
        requestId,
        skip: [...skipped],
        ...(pipeline ? { names: { pipeline: pipelineName.trim() } } : {}),
        ...(groupId ? { groupId } : {}),
      },
      {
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
          if (isGroupGone(error)) setGroupId(undefined);
        },
      },
    );

  const madePipeline = applied?.parts.find(({ type }) => type === "pipeline");
  const seeAction = madePipeline
    ? { label: t("modal.seePipeline"), to: pipelinePath(madePipeline.id) }
    : canSeeContacts && applied?.parts.some(({ type }) => type === "tag")
      ? { label: t("modal.seeTags"), to: ROUTE_PATHS.contactTags }
      : null;
  const action = !applied
    ? {
        primaryActionLabel: t("modal.apply"),
        onPrimaryAction: submit,
        isPrimaryDisabled: hasNothing,
        isPrimaryLoading: apply.isPending,
      }
    : seeAction
      ? {
          primaryActionLabel: seeAction.label,
          onPrimaryAction: () => navigate(seeAction.to),
        }
      : {};

  return (
    <AppModal
      isOpen
      onClose={onClose}
      isLocked={apply.isPending}
      title={model?.name ?? t("modal.title")}
      description={model?.description}
      size={pipeline ? "lg" : "md"}
      scrollBehavior="inside"
      submitOnEnter={pipeline !== undefined && !applied}
      cancelActionLabel={applied ? t("modal.close") : undefined}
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
        <Stack gap="5" inert={apply.isPending}>
          <Text fontSize="sm" color="text.secondary">
            {t(applied ? "modal.applied" : "modal.choose")}
          </Text>
          {pipeline ? (
            <Stack as="section" gap="4">
              {applied ? (
                <Flex align="center" justify="space-between" gap="3">
                  <Text textStyle="label" color="text.primary">
                    {pipeline.label}
                  </Text>
                  <PartState part={pipeline} isApplied />
                </Flex>
              ) : (
                <PipelineFields
                  nameRef={nameRef}
                  name={pipelineName}
                  onNameChange={(name) => {
                    setTypedName(name);
                    setTakenName(false);
                  }}
                  nameError={hasTakenName ? t("pipeline.nameTaken") : undefined}
                  groupId={groupId}
                  onGroupChange={setGroupId}
                />
              )}
              <StageStrip stages={pipeline.stages} />
              {model?.area === "service" ? (
                <Text fontSize="xs" color="text.muted">
                  {t("pipeline.serviceHint")}
                </Text>
              ) : null}
            </Stack>
          ) : null}
          <PartList
            parts={parts}
            skipped={skipped}
            onToggle={toggle}
            isApplied={applied !== undefined}
          />
          {!applied && parts.some(({ isNew }) => !isNew) ? (
            <Text fontSize="xs" color="text.muted">
              {t("modal.reuseHint")}
            </Text>
          ) : null}
        </Stack>
      )}
    </AppModal>
  );
}
