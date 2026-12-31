import { useLoadingPhase } from "@/design-system/motion";
import { CardLayoutContext } from "../context/cardLayout";
import { useReducedMotion } from "@/design-system/motion/hooks/useReducedMotion";
import {
  useStageWindow,
  useStageAnchor,
} from "@/modules/pipeline/hooks/useStageWindow";

import { useContext, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useDroppable } from "@dnd-kit/core";

import { gsap } from "@/design-system/motion/runtime/gsapRuntime";
import { useTranslation } from "react-i18next";

import type {
  DealFilter,
  DealSort,
  PipelineStage,
} from "@/modules/pipeline/domain/entities/Pipeline";
import { useDealColumnInfiniteQuery } from "@/modules/pipeline/application/queries/usePipelineDeals";

import type { DealActions } from "@/modules/pipeline/components/DealCardView";
import { useDragFeedback } from "@/modules/pipeline/components/dragFeedback";
import { type DragData } from "@/modules/pipeline/components/SortableDealCard";

export interface StageColumnProps extends DealActions {
  selectedIds?: ReadonlySet<string>;
  onCardsRemoved?: (ids: string[]) => void;
  pipelineId: string;
  stage: PipelineStage;
  eager: boolean;
  /** Deals that match the filter here, from the board's counts. */
  count: number | undefined;
  filter: DealFilter;
  sort: DealSort;
  isFiltered: boolean;
  now: number;
  /** "+" in the header: a new deal here. Not in Concluído. */
  onAdd?: (stage: PipelineStage) => void;
  /** Where the card being dragged would go here; null when not here. */
  dropSlot: number | null;
}
export function useStageColumnController({
  pipelineId,
  stage,
  eager,
  count,
  filter,
  sort,
  isFiltered,
  now,
  onAdd,
  dropSlot,
  selectedIds,
  onCardsRemoved,
  onSelect,
  ...actions
}: StageColumnProps) {
  const { t } = useTranslation("pipeline");
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const { draggingId, dragHeight, landing } = useDragFeedback();
  const previous = useRef<string[]>([]);
  const { ready, anchor } = useStageWindow(
    list,
    eager,
    JSON.stringify([pipelineId, filter, sort]),
    dropSlot !== null ||
      landing?.stageId === stage.id ||
      !!(draggingId && previous.current.includes(draggingId)),
  );
  const layout = useContext(CardLayoutContext);
  const column = useDealColumnInfiniteQuery(
    pipelineId,
    stage.id,
    filter,
    sort,
    ready,
    layout.some((key) => key.includes(":")),
  );
  const phase = useLoadingPhase(ready && column.isPending);
  // Only mounted cards participate in selection, scroll restoration and drops.
  const visible = ready && phase === "ready";
  const deals = useMemo(
    () =>
      visible ? (column.data?.pages.flatMap((page) => page.deals) ?? []) : [],
    [column.data, visible],
  );
  const items = useMemo(() => deals.map((deal) => deal.id), [deals]);
  // Old pages can remain on screen briefly during a filter change.
  const select = column.isPlaceholderData ? undefined : onSelect;

  useLayoutEffect(() => {
    if (!visible || column.isPlaceholderData) return;
    const loaded = new Set(items);
    const gone = previous.current.filter(
      (id) => !loaded.has(id) && selectedIds?.has(id),
    );
    previous.current = items;
    if (gone.length) onCardsRemoved?.(gone);
  }, [items, onCardsRemoved, selectedIds, visible, column.isPlaceholderData]);
  const picked = selectedIds?.size
    ? items.filter((id) => selectedIds.has(id)).length
    : 0;

  const isTarget = dropSlot !== null;
  // The shadow goes before the card at the slot (the dragged one left out),
  // or after the last one.
  const rest =
    draggingId && isTarget ? items.filter((id) => id !== draggingId) : items;
  const shadowBefore = dropSlot !== null ? (rest[dropSlot] ?? null) : null;
  const shadowAtEnd = dropSlot !== null && shadowBefore === null;
  // Short and empty lists do not need a virtual scroller.
  const virtual = deals.length > 12;
  const initialPosition = useStageAnchor(list, items, anchor, virtual);
  const reduced = useReducedMotion();
  const tops = useRef(new Map<string, number>());

  // While a card is dragged, the cards the shadow pushes glide to their new
  // place instead of jumping (FLIP: from where they were drawn to where they are).
  useLayoutEffect(() => {
    const element = list;
    // Virtuoso owns the position and height of each virtual row.
    if (!element || virtual || reduced) {
      tops.current.clear();
      return;
    }
    const isDragging = draggingId !== null;
    const ctx = gsap.context(() => {
      element
        .querySelectorAll<HTMLElement>("[data-deal-id]")
        .forEach((card) => {
          const id = card.dataset.dealId ?? "";
          const top = card.offsetTop;
          const before = tops.current.get(id);
          if (
            isDragging &&
            id !== draggingId &&
            before !== undefined &&
            before !== top
          ) {
            gsap.fromTo(
              card,
              { y: before - top },
              { y: 0, duration: 0.22, ease: "power2.out", overwrite: "auto" },
            );
          }
          tops.current.set(id, top);
        });
    }, element);
    return () => ctx.revert();
  }, [dropSlot, draggingId, deals, list, virtual, reduced]);
  const { setNodeRef, isOver } = useDroppable({
    id: `stage:${stage.id}`,
    disabled: !visible || column.isPlaceholderData,
    data: { type: "stage", stageId: stage.id, items } satisfies DragData,
  });
  return {
    stage,
    count,
    isFiltered,
    now,
    onAdd,
    selectedIds,
    actions,
    t,
    list,
    setList,
    dragHeight,
    ready,
    phase,
    column,
    deals,
    items,
    select,
    picked,
    isTarget,
    shadowBefore,
    shadowAtEnd,
    virtual,
    initialPosition,
    setNodeRef,
    isOver,
  };
}
