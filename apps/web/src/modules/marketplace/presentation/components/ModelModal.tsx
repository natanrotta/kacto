import { useState } from "react";
import { Flex, Skeleton, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { useFeature } from "@/core/access/FeatureContext";
import { AppError } from "@/core/errors/AppError";
import { TagChip } from "@/modules/contacts";
import {
  useApplyMarketplaceModel,
  useMarketplaceModel,
} from "@/modules/marketplace/application/query/useMarketplace";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { CheckboxField } from "@/shared/components/forms/CheckboxField";
import { FiCheck, FiSearch } from "@/shared/components/icons";
import { AppModal } from "@/shared/components/ui/AppModal";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import { StatusBadge } from "@/shared/components/ui/StatusBadge";
import { useNotify } from "@/shared/hooks/useNotify";
import { newIdempotencyKey } from "@/shared/utils/idempotencyKey";

/** Out of the catalog, or of a kind the user cannot create. */
const isGone = (error: unknown) =>
  error instanceof AppError && [403, 404].includes(error.statusCode);

interface ModelModalProps {
  modelKey: string;
  onClose: () => void;
}

/**
 * A model before it is applied: each piece, whether the account already has
 * it, and a tick to leave it out. Once applied, the same list says what was
 * created. Mount it by key: every opening is an intent of its own.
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

  const applied = apply.data;
  const parts = applied?.parts ?? query.data?.parts ?? [];
  const chosen = parts.filter(({ key }) => !skipped.has(key));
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
      { requestId, skip: [...skipped] },
      {
        onSuccess: (done) =>
          showSuccess(
            t("modal.done", {
              count: done.parts.filter(({ isNew }) => isNew).length,
            }),
          ),
      },
    );

  const action = applied
    ? canSeeContacts
      ? {
          primaryActionLabel: t("modal.seeTags"),
          onPrimaryAction: () => navigate(ROUTE_PATHS.contactTags),
        }
      : {}
    : {
        primaryActionLabel: t("modal.apply"),
        onPrimaryAction: submit,
        isPrimaryDisabled: chosen.length === 0,
        isPrimaryLoading: apply.isPending,
      };

  return (
    <AppModal
      isOpen
      onClose={onClose}
      isLocked={apply.isPending}
      title={model?.name ?? t("modal.title")}
      description={model?.description}
      size="md"
      scrollBehavior="inside"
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
        <Stack gap="4" inert={apply.isPending}>
          <Text fontSize="sm" color="text.secondary">
            {t(applied ? "modal.applied" : "modal.choose")}
          </Text>
          <Stack as="ul" gap="2.5" listStyleType="none">
            {parts.map((part) => (
              <Flex
                as="li"
                key={part.key}
                align="center"
                justify="space-between"
                gap="3"
              >
                {applied ? (
                  <TagChip label={part.label} color={part.color} />
                ) : (
                  <CheckboxField
                    label={<TagChip label={part.label} color={part.color} />}
                    checked={!skipped.has(part.key)}
                    onChange={(isChosen) => toggle(part.key, isChosen)}
                  />
                )}
                <PartState part={part} isApplied={applied !== undefined} />
              </Flex>
            ))}
          </Stack>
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

function PartState({
  part,
  isApplied,
}: {
  part: MarketplacePart;
  isApplied: boolean;
}) {
  const { t } = useTranslation("marketplace");
  if (!part.isNew)
    return <StatusBadge status="neutral" label={t("part.exists")} hideDot />;
  if (!isApplied)
    return <StatusBadge status="info" label={t("part.new")} hideDot />;
  return (
    <Flex align="center" gap="1" textStyle="caption" color="status.success.fg">
      <FiCheck aria-hidden />
      {t("part.created")}
    </Flex>
  );
}
