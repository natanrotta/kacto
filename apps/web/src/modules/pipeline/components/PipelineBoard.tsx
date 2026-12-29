import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Flex, Skeleton, Stack } from "@chakra-ui/react";
import {
  type Announcements,
  closestCorners,
  type CollisionDetection,
  pointerWithin,
  DndContext,
  type Active,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  type Over,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { MOTION } from "@/design-system/motion";
import { gsap, useGsapScope } from "@/design-system/motion/runtime/gsapRuntime";
import { useTranslation } from "react-i18next";
import type {
  DealCard,
  DealFilter,
  DealSort,
  PipelineBoard as BoardCounts,
  PipelineStage,
} from "@/modules/pipeline/domain/entities/Pipeline";
import { useFillHeight } from "@/modules/pipeline/hooks/useFillHeight";
import { type DropPlace, dropPlace } from "@/modules/pipeline/application/cache/dealMove";
import { type DealActions, DealCardView } from "./DealCardView";
import { DragFeedbackContext, type DropSlot, type Landing, slotIndexAt, visibleSlotOffset } from "./dragFeedback";
import type { DragData } from "./SortableDealCard";
import { COLUMN_WIDTH, StageColumn } from "./StageColumn";

interface PipelineBoardProps extends DealActions {
  selectedIds?: ReadonlySet<string>;
  onCardsRemoved?: (ids: string[]) => void;
  pipelineId: string;
  stages: PipelineStage[];
  counts: BoardCounts | undefined;
  filter: DealFilter;
  sort: DealSort;
  isFiltered: boolean;
  now: number;
  onAdd: (stage: PipelineStage) => void;
  /** A card dropped somewhere it can go. */
  onMove: (deal: DealCard, toStageId: string, place: DropPlace) => void;
  /** An open card dropped on Concluído: won or lost is asked first. */
  onDropOnExit: (deal: DealCard) => void;
}

const dataOf = (data: unknown): DragData | undefined => data as DragData | undefined;
// A tall empty column can lose to the corners of a card next door.
// For pointer and touch, the whole stage under the pointer owns the drop.
// Keyboard drags have no pointer and still navigate by card geometry.
const boardCollision: CollisionDetection = (args) =>
  args.pointerCoordinates
    ? pointerWithin({
        ...args,
        droppableContainers: args.droppableContainers.filter(
          (container) => dataOf(container.data.current)?.type === "stage",
        ),
      })
    : closestCorners(args);

const noop = () => undefined;
/** Under the panel's foot: the board's own breathing room. */
const BOARD_GAP_PX = 24;
/** A move whose card never shows up (it failed, or waits behind another):
 *  the copy goes after this long. */
const LANDING_TIMEOUT_MS = 3000;
/** How long after a drop a click is the drop's own, not a click. */
const JUST_DRAGGED_MS = 250;

/** The ids of the column `over` belongs to, as shown. */
const itemsOf = (over: Over): string[] => {
  const data = dataOf(over.data.current);
  if (data?.type === "stage") return data.items;
  return (over.data.current as { sortable?: { items: string[] } }).sortable?.items ?? [];
};

/** The stages of an origin side by side, Base first and Concluído last, each
 *  a column of its deals; the board fills the screen, scrolls sideways and
 *  each column scrolls on its own. A card is dragged to any place of any
 *  column (in a time order, only to another column's top): a line says where
 *  it goes, and dropped it glides there. */
export const PipelineBoard = memo(function PipelineBoard({
  stages,
  counts,
  onAdd,
  onMove,
  onDropOnExit,
  ...column
}: PipelineBoardProps) {
  const { t } = useTranslation("pipeline");
  const [active, setActive] = useState<DealCard | null>(null);
  const [slot, setSlot] = useState<DropSlot | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [landingDeal, setLandingDeal] = useState<DealCard | null>(null);
  const fill = useFillHeight<HTMLDivElement>(BOARD_GAP_PX);
  // Stagger the leading columns only. Leave the drop targets' geometry
  // untouched, including during a drag that starts before the fade ends.
  useGsapScope(fill.ref, (root) => {
    const columns = root.querySelectorAll(":scope > [data-cy='pipeline-stage']:nth-child(-n+4)");
    if (!columns.length) return;
    gsap.fromTo(columns, { opacity: 0.45 }, {
      opacity: 1,
      duration: MOTION.base / 1000,
      stagger: (3 * MOTION.stagger) / 1000,
      ease: "power2.out",
      clearProps: "opacity",
    });
  }, []);
  /** The dragged card's place in its column when picked up. */
  const dragIndex = useRef(0);
  const [dragHeight, setDragHeight] = useState(0);
  /** When the last drag ended: the click that ends it opens nothing. */
  const droppedAt = useRef(0);
  const sensors = useSensors(
    // Let the long-press sensor own touch. PointerSensor also claims touches.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const stageName = useMemo(() => {
    const names = new Map(stages.map((stage) => [stage.id, stage.name]));
    return (data: unknown) => names.get(dataOf(data)?.stageId ?? "") ?? "";
  }, [stages]);
  const announcements = useMemo<Announcements>(() => {
    const nameOf = (data: unknown) => {
      const value = dataOf(data);
      return value?.type === "card" ? value.deal.contact.name : "";
    };
    return {
      onDragStart: ({ active: dragged }) =>
        t("deals.drag.pickedUp", { name: nameOf(dragged.data.current) }),
      onDragOver: ({ active: dragged, over }) =>
        over
          ? t("deals.drag.over", {
              name: nameOf(dragged.data.current),
              stage: stageName(over.data.current),
            })
          : undefined,
      onDragEnd: ({ active: dragged, over }) =>
        over
          ? t("deals.drag.dropped", {
              name: nameOf(dragged.data.current),
              stage: stageName(over.data.current),
            })
          : t("deals.drag.cancelled", { name: nameOf(dragged.data.current) }),
      onDragCancel: ({ active: dragged }) =>
        t("deals.drag.cancelled", { name: nameOf(dragged.data.current) }),
    };
  }, [t, stageName]);

  // Virtual scrolling can unmount the picked row while the overlay is
  // still in the hand. dnd-kit then loses the original row's data.
  const sourceOf = (dragged: Active) => {
    const data = dataOf(dragged.data.current);
    return data?.type === "card" ? data.deal : active;
  };

  /** Where `dragged` goes with `over` under it, or null when nowhere new. */
  const slotOf = (dragged: Active, over: Over | null): DropSlot | null => {
    const deal = sourceOf(dragged);
    const to = dataOf(over?.data.current);
    if (!over || !deal || !to) return null;
    const target = stages.find((stage) => stage.id === to.stageId);
    if (!target) return null;
    const sameStage = target.id === deal.stageId;
    // Concluído asks won or lost first; a time order only takes the top.
    if (target.kind === "EXIT" && deal.status === "OPEN") return null;
    if (column.sort !== "manual") return sameStage ? null : { stageId: target.id, index: 0 };
    const items = itemsOf(over);
    // The cards of the column as drawn, without the dragged one: the slot is
    // after every card whose middle is above the dragged card's.
    const box = dragged.rect.current.translated;
    const cards = Array.from(
      document.querySelectorAll<HTMLElement>(`[data-stage-list="${target.id}"] [data-deal-id]`),
    ).filter((element) => element.dataset.dealId !== deal.id);
    const middles = cards.map((element) => {
      const rect = element.getBoundingClientRect();
      return rect.top + rect.height / 2;
    });
    const offset = visibleSlotOffset(
      Number(cards[0]?.dataset.dealIndex ?? 0),
      sameStage ? dragIndex.current : -1,
    );
    const index = offset + (box ? slotIndexAt(middles, box.top + box.height / 2) : middles.length);
    if (sameStage && items.indexOf(deal.id) === index) return null;
    return { stageId: target.id, index };
  };

  const onDragStart = ({ active: dragged }: DragStartEvent) => {
    const data = dataOf(dragged.data.current);
    // dnd-kit measures the card after this event: read it from the page.
    const card = document.querySelector<HTMLElement>(`[data-deal-id="${String(dragged.id)}"]`);
    setDragHeight(card?.offsetHeight ?? dragged.rect.current.initial?.height ?? 0);
    dragIndex.current =
      (dragged.data.current as { sortable?: { index: number } }).sortable?.index ?? 0;
    setLanding(null);
    setActive(data?.type === "card" ? data.deal : null);
  };

  // dnd-kit can fire both move and over before a single paint. Read
  // the current visible rows once, then measure synchronously on drop.
  const frame = useRef<number | null>(null);
  const latestMove = useRef<DragMoveEvent | null>(null);
  const cancelFrame = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    latestMove.current = null;
  }, []);
  useEffect(() => cancelFrame, [cancelFrame]);

  const onDragMove = (event: DragMoveEvent) => {
    latestMove.current = event;
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const move = latestMove.current;
      if (!move) return;
      const next = slotOf(move.active, move.over);
      setSlot((current) =>
        current?.stageId === next?.stageId && current?.index === next?.index ? current : next,
      );
    });
  };

  const onDragEnd = ({ active: dragged, over }: DragEndEvent) => {
    cancelFrame();
    const next = slotOf(dragged, over);
    const deal = sourceOf(dragged);
    const box = dragged.rect.current.translated;
    droppedAt.current = Date.now();
    setActive(null);
    setSlot(null);
    if (!deal) return;
    const target = stages.find((stage) => stage.id === dataOf(over?.data.current)?.stageId);
    if (target?.kind === "EXIT" && deal.status === "OPEN" && target.id !== deal.stageId) {
      onDropOnExit(deal);
    }
    const items = over ? itemsOf(over) : [];
    if (next) {
      onMove(deal, next.stageId, dropPlace(items, deal.id, next.index));
    }
    // Back to its own place when it goes nowhere new.
    const home = { stageId: deal.stageId, index: dragIndex.current };
    if (!box) return;
    setLandingDeal(deal);
    setLanding({ id: deal.id, ...(next ?? home), from: { left: box.left, top: box.top } });
  };

  const onLanded = useCallback(
    (id: string) => setLanding((current) => (current?.id === id ? null : current)),
    [],
  );
  useEffect(() => {
    if (!landing) return undefined;
    const timer = setTimeout(() => onLanded(landing.id), LANDING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [landing, onLanded]);
  const wasJustDragged = useCallback(() => Date.now() - droppedAt.current < JUST_DRAGGED_MS, []);
  const feedback = useMemo(
    () => ({ draggingId: active?.id ?? null, dragHeight, wasJustDragged, landing, onLanded }),
    [active, dragHeight, wasJustDragged, landing, onLanded],
  );

  return (
    <DragFeedbackContext.Provider value={feedback}>
      <DndContext
        sensors={sensors}
        collisionDetection={boardCollision}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: t("deals.drag.instructions") },
        }}
        onDragStart={onDragStart}
        onDragMove={onDragMove}
        onDragOver={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={({ active: dragged }) => onDragEnd({ active: dragged, over: null } as DragEndEvent)}
      >
        <Flex
          ref={fill.ref}
          gap="3"
          overflowX="auto"
          pb="2"
          align="stretch"
          h={fill.height ? `${fill.height}px` : "calc(100dvh - 220px)"}
          data-cy="pipeline-board"
        >
          {stages.map((stage, index) => (
            <StageColumn
              key={stage.id}
              eager={index < 3}
              stage={stage}
              count={counts?.stages.find((item) => item.stageId === stage.id)?.count}
              onAdd={stage.kind === "EXIT" ? undefined : onAdd}
              dropSlot={slot?.stageId === stage.id ? slot.index : null}
              {...column}
            />
          ))}
        </Flex>
        <DragOverlay dropAnimation={null}>
          {active ? <LiftedCard deal={active} now={column.now} /> : null}
        </DragOverlay>
      </DndContext>
      {landing && landingDeal && active === null ? (
        <LandingCopy deal={landingDeal} now={column.now} landing={landing} />
      ) : null}
    </DragFeedbackContext.Provider>
  );
});

/** The card in the hand: lifted off the board as it is picked up. */
function LiftedCard({ deal, now }: { deal: DealCard; now: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useGsapScope(ref, (card) => {
    gsap.fromTo(
      card,
      { scale: 1, rotate: 0 },
      {
        scale: 1.03,
        rotate: 1.5,
        duration: 0.2,
        ease: "power2.out",
      },
    );
  }, []);
  return (
    <Box
      ref={ref}
      w={COLUMN_WIDTH}
      borderRadius="xl"
      boxShadow="lg"
      cursor="grabbing"
      data-cy="pipeline-deal-lifted"
    >
      <DealCardView deal={deal} now={now} onOpen={noop} onClose={noop} onRemove={noop} />
    </Box>
  );
}

/** Where the card was let go, until it shows in its new place: no gap, and
 *  never a glimpse of it back where it came from. Drawn as the card in the
 *  hand, so the hand-over does not show. */
function LandingCopy({ deal, now, landing }: { deal: DealCard; now: number; landing: Landing }) {
  return (
    <Box
      aria-hidden
      position="fixed"
      left={`${landing.from.left}px`}
      top={`${landing.from.top}px`}
      w={COLUMN_WIDTH}
      borderRadius="xl"
      _motionSafe={{ transform: "scale(1.03) rotate(1.5deg)" }}
      boxShadow="lg"
      pointerEvents="none"
      zIndex="overlay"
      data-cy="pipeline-deal-landing"
    >
      <DealCardView deal={deal} now={now} onOpen={noop} onClose={noop} onRemove={noop} />
    </Box>
  );
}

/** The board while it loads: four columns of the same width. */
export function PipelineBoardSkeleton() {
  return (
    <DelayedSkeleton>
      <Flex gap="3" overflow="hidden" aria-hidden data-cy="pipeline-board-skeleton">
        {[0, 1, 2, 3].map((column) => (
          <Stack key={column} flex={`0 0 ${COLUMN_WIDTH}`} gap="2" p="2" borderRadius="12px" bg="bg.subtle">
            <Skeleton h="6" w="50%" />
            <Skeleton h="20" />
            <Skeleton h="20" />
          </Stack>
        ))}
      </Flex>
    </DelayedSkeleton>
  );
}
