import { Button, Stack, Text } from "@chakra-ui/react";

import { PIPELINE_WEBHOOK_LIMITS } from "@kacto/shared-types";

import {
  newWebhookDraft,
  webhookDraftOf,
} from "@/modules/pipeline/utils/pipelineWebhooks";
import {
  FiEdit2,
  FiPlus,
  FiSend,
  FiTrash2,
  FiWebhook,
  FiX,
} from "@/design-system/foundations/icons";
import { EntityCardSkeleton } from "@/modules/pipeline/components/EntityCardSkeleton";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { PageIconTile } from "@/design-system/layout/PageIconTile";

import { WebhookDetail } from "@/modules/pipeline/components/WebhookDetail";
import { WebhookForm } from "@/modules/pipeline/components/WebhookForm";
import { WebhookList } from "@/modules/pipeline/components/WebhookList";
import { usePipelineWebhooksModalController } from "@/modules/pipeline/hooks/usePipelineWebhooksModalController";
import type { PipelineWebhooksModalProps } from "@/modules/pipeline/hooks/usePipelineWebhooksModalController";

/** The origin's inbound webhooks, in one modal of one size: the list, a
 *  webhook (its URL, an example and a simulated test) and the form. */
export function PipelineWebhooksModal(props: PipelineWebhooksModalProps) {
  const {
    isOpen,
    onClose,
    detail,
    groups,
    tags,
    canAssign,
    t,
    formId,
    pipelineId,
    query,
    customTemplates,
    create,
    update,
    remove,
    test,
    setView,
    pendingDelete,
    setPendingDelete,
    tested,
    setTested,
    now,
    tagsById,
    webhooks,
    current,
    shown,
    toggle,
    openDetail,
    openForm,
    save,
    runTest,
    confirmDelete,
  } = usePipelineWebhooksModalController(props);

  const renderBody = () => {
    if (query.isError) {
      return (
        <EmptyState
          icon={FiWebhook}
          title={t("error.title")}
          description={t("error.description")}
          actionLabel={t("error.retry")}
          onAction={() => void query.refetch()}
          size="sm"
        />
      );
    }
    if (!webhooks) {
      return (
        <Stack gap="3">
          <EntityCardSkeleton />
          <EntityCardSkeleton />
        </Stack>
      );
    }
    if (shown.kind === "form") {
      return (
        <WebhookForm
          key={shown.opening}
          formId={formId}
          isEditing={shown.id !== null}
          initial={
            current
              ? webhookDraftOf(current)
              : newWebhookDraft(pipelineId, detail.stages)
          }
          detail={detail}
          groups={groups}
          tags={tags}
          templates={{
            list: customTemplates.data,
            isError: customTemplates.isError,
            onRetry: () => void customTemplates.refetch(),
          }}
          onSubmit={save}
        />
      );
    }
    if (shown.kind === "detail" && current) {
      return (
        <WebhookDetail
          webhook={current}
          detail={detail}
          tags={tagsById}
          templates={customTemplates.data}
          now={now}
          onBack={() => setView({ kind: "list" })}
          onToggle={toggle}
          canAssign={canAssign}
          testResult={tested?.id === current.id ? tested.result : null}
          onDismissTest={() => setTested(null)}
        />
      );
    }
    return (
      <WebhookList
        webhooks={webhooks}
        stages={detail.stages}
        tags={tagsById}
        now={now}
        onOpen={openDetail}
        onToggle={toggle}
      />
    );
  };

  const isFull = (webhooks?.length ?? 0) >= PIPELINE_WEBHOOK_LIMITS.perPipeline;
  const footer = (() => {
    if (shown.kind === "form") {
      return {
        cancelActionLabel: t("webhooks.form.cancel"),
        cancelActionIcon: <FiX aria-hidden />,
        onCancelAction: () =>
          setView(
            shown.id ? { kind: "detail", id: shown.id } : { kind: "list" },
          ),
        primaryActionLabel: t("webhooks.form.save"),
        primaryActionFormId: formId,
        isPrimaryLoading: create.isPending || update.isPending,
      };
    }
    if (shown.kind === "detail" && current) {
      return {
        footerLeft: (
          <Button
            size="sm"
            variant="outline"
            color="status.error.fg"
            borderColor="status.error.border"
            _hover={{ bg: "status.error.bg" }}
            onClick={() => setPendingDelete(current)}
            data-cy="pipeline-webhook-delete"
          >
            <FiTrash2 aria-hidden />
            {t("webhooks.detail.delete")}
          </Button>
        ),
        cancelActionLabel: t("webhooks.detail.edit"),
        cancelActionIcon: <FiEdit2 aria-hidden />,
        onCancelAction: () => openForm(current.id),
        primaryActionLabel: t("webhooks.detail.test"),
        primaryActionIcon: <FiSend aria-hidden />,
        onPrimaryAction: runTest,
        isPrimaryLoading: test.isPending,
      };
    }
    return {
      footerLeft:
        webhooks && webhooks.length > 0 ? (
          <Text fontSize="xs" color="text.muted">
            {isFull
              ? t("webhooks.limit", {
                  max: PIPELINE_WEBHOOK_LIMITS.perPipeline,
                })
              : t("webhooks.footnote")}
          </Text>
        ) : undefined,
      cancelActionLabel: t("webhooks.close"),
      primaryActionLabel: t("webhooks.new"),
      primaryActionIcon: <FiPlus aria-hidden />,
      onPrimaryAction: () => openForm(null),
      isPrimaryDisabled: !webhooks || isFull,
    };
  })();

  return (
    <>
      <AppModal
        isOpen={isOpen}
        onClose={onClose}
        title={t("webhooks.title")}
        description={t("webhooks.description")}
        titleIcon={<PageIconTile icon={FiWebhook} />}
        size="lg"
        height="min(680px, 90dvh)"
        {...footer}
      >
        {renderBody()}
      </AppModal>
      <ConfirmDialog
        isOpen={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        isLoading={remove.isPending}
        isDanger
        title={t("webhooks.delete.title", { name: pendingDelete?.name ?? "" })}
        description={t("webhooks.delete.description")}
        confirmLabel={t("webhooks.delete.confirm")}
      />
    </>
  );
}
