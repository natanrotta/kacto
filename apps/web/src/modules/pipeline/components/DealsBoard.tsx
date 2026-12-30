import { DEFAULT_CARD_FIELDS } from "@kacto/shared-types";
import { CardLayoutContext } from "../context/cardLayout";
import { ActiveFieldFilters } from "@/modules/custom-fields";

import { Stack } from "@chakra-ui/react";

import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";

import { BoardToolbar } from "@/modules/pipeline/components/BoardToolbar";
import { CloseDealModal } from "@/modules/pipeline/components/CloseDealModal";
import { DealBulkActions } from "@/modules/pipeline/components/DealBulkActions";
import { DealModal } from "@/modules/pipeline/components/DealModal";
import { PipelineBoard } from "@/modules/pipeline/components/PipelineBoard";
import { useDealsBoardController } from "@/modules/pipeline/hooks/useDealsBoardController";
import type { DealsBoardProps } from "@/modules/pipeline/hooks/useDealsBoardController";

/** The deals of an origin: the filters, the columns, the deal beside them
 *  and every action on a deal but creating and importing (the header's). */
export function DealsBoard(props: DealsBoardProps) {
  const {
    detail,
    onEditStages,
    onOpenWebhooks,
    t,
    pipelineId,
    tagsQuery,
    userAvatarRef,
    agents,
    setAgentsOpen,
    filters,
    boardQuery,
    updateStatus,
    deleteDeal,
    now,
    openDealId,
    setOpenDealId,
    closing,
    setClosing,
    removing,
    setRemoving,
    scope,
    selected,
    toggleSelection,
    finishSelection,
    clearSelection,
    tags,
    isFiltered,
    addToStage,
    openDeal,
    closeDeal,
    reopen,
    remove,
    moveTo,
    dropOnExit,
    moveToStage,
    confirmClose,
    confirmRemove,
  } = useDealsBoardController(props);

  return (
    <Stack gap="4">
      <BoardToolbar
        pipeline={detail.pipeline}
        stages={detail.stages}
        fields={filters.fields}
        onFieldsChange={filters.setFields}
        search={filters.search}
        onSearchChange={filters.setSearch}
        onAgentsOpen={setAgentsOpen}
        tagIds={filters.tagIds}
        onToggleTag={filters.toggleTag}
        onClearTags={filters.clearTags}
        status={filters.status}
        onStatusChange={filters.setStatus}
        agents={agents}
        userAvatarRef={userAvatarRef}
        assignee={filters.assignee}
        onAssigneeChange={filters.setAssignee}
        sort={filters.sort}
        onSortChange={filters.setSort}
        counts={boardQuery.data}
        onEditStages={onEditStages}
        onOpenWebhooks={onOpenWebhooks}
      />
      {filters.fields && (
        <ActiveFieldFilters
          kind="deal"
          stages={detail.stages}
          value={filters.fields}
          onChange={filters.setFields}
        />
      )}
      {selected.size ? (
        <DealBulkActions
          key={scope}
          ids={selected}
          tags={tags}
          detail={detail}
          onDone={finishSelection}
          onClear={clearSelection}
        />
      ) : null}
      <CardLayoutContext.Provider
        value={detail.pipeline.cardFields ?? DEFAULT_CARD_FIELDS}
      >
        <PipelineBoard
          selectedIds={selected}
          onSelect={toggleSelection}
          onCardsRemoved={finishSelection}
          pipelineId={pipelineId}
          stages={detail.stages}
          counts={boardQuery.data}
          filter={filters.filter}
          sort={filters.sort}
          isFiltered={isFiltered}
          now={now}
          onAdd={addToStage}
          onOpen={openDeal}
          onClose={closeDeal}
          onRemove={remove}
          onMove={moveTo}
          onDropOnExit={dropOnExit}
        />
      </CardLayoutContext.Provider>
      <DealModal
        dealId={openDealId}
        pipelineId={pipelineId}
        stages={detail.stages}
        tags={tags}
        areTagsLoaded={tagsQuery.isSuccess}
        agents={agents}
        now={now}
        onClose={() => setOpenDealId(null)}
        onCloseDeal={closeDeal}
        onReopen={reopen}
        onRemove={remove}
        onMoveStage={moveToStage}
      />
      {closing ? (
        <CloseDealModal
          key={
            closing.dropped
              ? closing.deal.id
              : `${closing.deal.id}-${closing.status}`
          }
          isOpen
          onClose={() => setClosing(null)}
          status={closing.status}
          name={closing.deal.contact.name}
          isSaving={updateStatus.isPending}
          onConfirm={confirmClose}
          onStatusChange={
            closing.dropped
              ? (status) =>
                  setClosing((current) => current && { ...current, status })
              : undefined
          }
        />
      ) : null}
      <ConfirmDialog
        isOpen={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={confirmRemove}
        isLoading={deleteDeal.isPending}
        isDanger
        title={t("deals.remove.title", { name: removing?.contact.name ?? "" })}
        description={t("deals.remove.description")}
        confirmLabel={t("deals.remove.confirm")}
      />
    </Stack>
  );
}
