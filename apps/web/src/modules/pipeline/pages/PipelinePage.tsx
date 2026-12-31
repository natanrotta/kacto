import { useLoadingPhase } from "@/design-system/motion";
import { SalesMonthsModal } from "../components/SalesMonthsModal";
import { SelectField } from "@/design-system/forms/SelectField";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { Box, Button, Flex, Text } from "@chakra-ui/react";

import { DealCreateModal } from "@/modules/pipeline/components/DealCreateModal";
import { GroupModal } from "@/modules/pipeline/components/GroupModal";
import { ImportContactsModal } from "@/modules/pipeline/components/ImportContactsModal";
import { OriginModal } from "@/modules/pipeline/components/OriginModal";
import { OriginSwitcher } from "@/modules/pipeline/components/OriginSwitcher";
import { DealsBoard } from "@/modules/pipeline/components/DealsBoard";
import { PipelineBoardSkeleton } from "@/modules/pipeline/components/PipelineBoardSkeleton";
import { PipelineWebhooksModal } from "@/modules/pipeline/components/PipelineWebhooksModal";
import { StagesEditorModal } from "@/modules/pipeline/components/StagesEditorModal";

import { pipelinePath } from "@/modules/pipeline/utils/pipelinePath";
import { FiKanban, FiPlus, FiUsers } from "@/design-system/foundations/icons";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { PageHeader } from "@/design-system/layout/PageHeader";
import {
  PAGE_GUTTER_TOP,
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";

import { usePipelinePageController } from "@/modules/pipeline/hooks/usePipelinePageController";
import { isPipelineMissing } from "@/modules/pipeline/hooks/usePipelinePageController";

/** The board of one origin, chosen in the selector of the header
 *  ("Pipeline / group › origin"), with the import and a new deal beside it;
 *  the stages and the webhooks open from the gear of the board's toolbar. With no origin in the address, the one opened last (or the
 *  first) opens. */
export function PipelinePage() {
  const {
    t,
    isAdmin,
    navigate,
    pipelineId,
    groupsQuery,
    setSearch,
    visible,
    options,
    tagsQuery,
    detailQuery,
    deleteGroup,
    deletePipeline,
    opened,
    setOpened,
    pendingDelete,
    retirement,
    setPendingDelete,
    groups,
    detail,
    open,
    createDeal,
    confirmDelete,
    hasOrigins,
  } = usePipelinePageController();
  const phase = useLoadingPhase(
    !detail &&
      !groupsQuery.isError &&
      !detailQuery.isError &&
      !(groups && !hasOrigins && !groupsQuery.hasNextPage),
    "primary",
  );

  const renderBody = () => {
    if (phase !== "ready") return <PipelineBoardSkeleton phase={phase} />;
    if (groupsQuery.isError) {
      return (
        <EmptyState
          icon={FiKanban}
          title={t("error.title")}
          description={t("error.description")}
          actionLabel={t("error.retry")}
          onAction={() => void groupsQuery.refetch()}
          size="sm"
        />
      );
    }
    if (groups && !hasOrigins && !groupsQuery.hasNextPage) {
      return (
        <EmptyState
          icon={FiKanban}
          title={t("empty.title")}
          description={t("empty.description")}
          actionLabel={t("empty.action")}
          onAction={() => open({ kind: "origin", origin: null })}
          size="md"
        />
      );
    }
    if (detailQuery.isError && !isPipelineMissing(detailQuery.error)) {
      return (
        <EmptyState
          icon={FiKanban}
          title={t("error.title")}
          description={t("error.description")}
          actionLabel={t("error.retry")}
          onAction={() => void detailQuery.refetch()}
          size="sm"
        />
      );
    }
    if (!detail) return <PipelineBoardSkeleton />;
    return (
      <DealsBoard
        key={detail.pipeline.id}
        detail={detail}
        onCreate={createDeal}
        onEditStages={() => open({ kind: "stages" })}
        onOpenWebhooks={() => open({ kind: "webhooks" })}
      />
    );
  };

  return (
    <>
      <PageHeader
        icon={FiKanban}
        title={t("title")}
        titleAfter={
          groups && groups.length > 0 ? (
            <Flex align="baseline" gap="2.5" minW={0} ms="1">
              <Text
                as="span"
                aria-hidden
                color="text.muted"
                fontSize="lg"
                fontWeight="light"
              >
                /
              </Text>
              <OriginSwitcher
                groups={visible.data ?? []}
                currentDetail={detail}
                onSearch={setSearch}
                hasNext={visible.hasNextPage}
                loading={visible.isFetching}
                loadMore={() => void visible.loadMore()}
                currentId={pipelineId}
                onSelect={(id) => navigate(pipelinePath(id))}
                onCreateGroup={() => open({ kind: "group", group: null })}
                onEditGroup={(group) => open({ kind: "group", group })}
                onDeleteGroup={(group) =>
                  setPendingDelete({ kind: "group", group })
                }
                onCreateOrigin={(groupId) =>
                  open({
                    kind: "origin",
                    origin: null,
                    groupId: groupId ?? detail?.group.id,
                  })
                }
                onEditOrigin={(origin) => open({ kind: "origin", origin })}
                onDeleteOrigin={
                  isAdmin
                    ? (origin) => setPendingDelete({ kind: "origin", origin })
                    : undefined
                }
              />
            </Flex>
          ) : null
        }
        // Kept while another origin loads, so the header does not jump.
        actions={
          hasOrigins ? (
            <Flex gap="2" align="center" wrap="wrap">
              {isAdmin && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => open({ kind: "months" })}
                >
                  {t("months.title")}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => open({ kind: "import" })}
                disabled={!detail}
                data-cy="pipeline-import"
              >
                <FiUsers aria-hidden />
                {t("deals.import.open")}
              </Button>
              <Button
                size="sm"
                onClick={() => open({ kind: "deal" })}
                disabled={!detail}
                data-cy="pipeline-add-deal"
              >
                <FiPlus aria-hidden />
                {t("deals.add")}
              </Button>
            </Flex>
          ) : null
        }
      />
      {/* The board on the canvas gray, from the header's hairline to the
          panel's foot. */}
      <Box
        flex="1"
        display="flex"
        flexDirection="column"
        mx={PAGE_GUTTER_X_BLEED}
        mt={PAGE_GUTTER_TOP_BLEED}
        mb="-6"
        px={PAGE_GUTTER_X}
        pt={PAGE_GUTTER_TOP}
        pb="6"
        bg="bg.canvas"
      >
        {renderBody()}
      </Box>
      {opened?.kind === "group" ? (
        <GroupModal
          key={opened.opening}
          isOpen
          onClose={() => setOpened(null)}
          group={opened.group}
        />
      ) : null}
      {opened?.kind === "origin" ? (
        <OriginModal
          key={opened.opening}
          isOpen
          onClose={() => setOpened(null)}
          groups={options ?? groups ?? []}
          origin={opened.origin}
          initialGroupId={opened.groupId}
          onCreated={(id) => navigate(pipelinePath(id))}
        />
      ) : null}
      {opened?.kind === "deal" && detail ? (
        <DealCreateModal
          key={opened.opening}
          isOpen
          onClose={() => setOpened(null)}
          detail={detail}
          groups={options ?? groups ?? []}
          initialStageId={opened.stageId}
          tags={tagsQuery.data ?? []}
        />
      ) : null}
      {opened?.kind === "import" && detail ? (
        <ImportContactsModal
          key={opened.opening}
          isOpen
          onClose={() => setOpened(null)}
          detail={detail}
          tags={tagsQuery.data ?? []}
        />
      ) : null}
      {opened?.kind === "stages" && detail ? (
        <StagesEditorModal
          key={opened.opening}
          isOpen
          onClose={() => setOpened(null)}
          detail={detail}
        />
      ) : null}
      {opened?.kind === "webhooks" && detail ? (
        <PipelineWebhooksModal
          key={opened.opening}
          isOpen
          onClose={() => setOpened(null)}
          detail={detail}
          groups={options ?? groups ?? []}
          tags={tagsQuery.data ?? []}
          canAssign={isAdmin}
        />
      ) : null}
      {opened?.kind === "months" && isAdmin && (
        <SalesMonthsModal onClose={() => setOpened(null)} />
      )}
      <ConfirmDialog
        isOpen={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        isLoading={
          deleteGroup.isPending ||
          deletePipeline.isPending ||
          (pendingDelete?.kind === "origin" &&
            !retirement.isError &&
            retirement.isFetching)
        }
        title={
          pendingDelete?.kind === "group"
            ? t("deleteGroup.title", { name: pendingDelete.group.name })
            : t("deleteOrigin.title", {
                name: pendingDelete?.origin.name ?? "",
              })
        }
        description={
          pendingDelete?.kind === "group"
            ? t("deleteGroup.description")
            : pendingDelete?.kind === "origin" &&
              (retirement.isError ? (
                <RetryNotice
                  title={t("error.title")}
                  description={t("deleteOrigin.failed")}
                  retryLabel={t("error.retry")}
                  onRetry={() => void retirement.refetch()}
                />
              ) : retirement.data ? (
                <Box>
                  <Text>
                    {t("deleteOrigin.description", {
                      open: retirement.data.open,
                      closed: retirement.data.closed,
                    })}
                  </Text>
                  {retirement.data.open + retirement.data.closed > 0 && (
                    <Box mt="3">
                      <SelectField
                        searchable
                        label={t("deleteOrigin.target")}
                        value={pendingDelete.destination ?? "trash"}
                        onChange={(destination) =>
                          setPendingDelete({ ...pendingDelete, destination })
                        }
                        options={[
                          { value: "trash", label: t("deleteOrigin.trash") },
                          ...(options ?? groups ?? []).flatMap((group) =>
                            group.pipelines
                              .filter(
                                (origin) =>
                                  origin.id !== pendingDelete.origin.id,
                              )
                              .map((origin) => ({
                                value: origin.id,
                                label: origin.name,
                              })),
                          ),
                        ]}
                      />
                      <Text mt="2">
                        {t(
                          pendingDelete.destination &&
                            pendingDelete.destination !== "trash"
                            ? "deleteOrigin.move"
                            : "deleteOrigin.retention",
                        )}
                      </Text>
                    </Box>
                  )}
                </Box>
              ) : null)
        }
        confirmLabel={t(
          pendingDelete?.kind === "group"
            ? "deleteGroup.confirm"
            : "deleteOrigin.confirm",
        )}
      />
    </>
  );
}
