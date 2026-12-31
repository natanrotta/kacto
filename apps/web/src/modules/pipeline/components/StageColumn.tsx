import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { refreshFeedback } from "@/design-system/motion";
import { memo } from "react";
import { useReducedMotion } from "@/design-system/motion/hooks/useReducedMotion";
import { COLUMN_WIDTH } from "@/modules/pipeline/hooks/useStageWindow";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { Checkbox } from "@/design-system/primitives/checkbox";
import { retryDeadline } from "@/core/errors/AppError";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { Fragment, useLayoutEffect, useRef } from "react";
import {
  Box,
  Button,
  Flex,
  Icon,
  IconButton,
  Skeleton,
  Stack,
  Text,
  VisuallyHidden,
} from "@chakra-ui/react";
import { Virtuoso } from "react-virtuoso";

import { SortableContext, type SortingStrategy } from "@dnd-kit/sortable";
import { gsap } from "@/design-system/motion/runtime/gsapRuntime";

import { TagDot } from "@/modules/contacts";

import {
  FiFlag,
  FiLock,
  FiPlus,
  FiSearch,
} from "@/design-system/foundations/icons";

import { SortableDealCard } from "@/modules/pipeline/components/SortableDealCard";
import { useStageColumnController } from "@/modules/pipeline/hooks/useStageColumnController";
import type { StageColumnProps } from "@/modules/pipeline/hooks/useStageColumnController";

export { COLUMN_WIDTH };

/** dnd-kit moves nothing: the shadow of the dragged card makes the room. */
const keepInPlace: SortingStrategy = () => null;

/** One stage of the board: its header (color, name, count, entry or exit),
 *  its deals a page at a time and, but in Concluído, "Adicionar negócio" at
 *  the end. */
export const StageColumn = memo(function StageColumn(props: StageColumnProps) {
  const {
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
  } = useStageColumnController(props);

  const renderCard = (deal: (typeof deals)[number]) => (
    <Fragment key={deal.id}>
      {shadowBefore === deal.id ? <DropShadow height={dragHeight} /> : null}
      <SortableDealCard
        deal={deal}
        now={now}
        {...actions}
        selected={selectedIds?.has(deal.id)}
        onSelect={select}
      />
    </Fragment>
  );
  const fixed =
    stage.kind === "ENTRY"
      ? { label: t("deals.entry"), title: t("deals.entryLocked"), icon: FiLock }
      : stage.kind === "EXIT"
        ? { label: t("deals.exit"), title: t("deals.exitLocked"), icon: FiFlag }
        : null;
  const FixedIcon = fixed?.icon;

  return (
    <Stack
      as="section"
      ref={setNodeRef}
      aria-label={stage.name}
      flex={`0 0 ${COLUMN_WIDTH}`}
      gap="1"
      p="2"
      borderRadius="2xl"
      borderWidth="1px"
      borderColor={isOver || isTarget ? "border.focus" : "border.subtle"}
      bg={isTarget ? "bg.emphasized" : "bg.subtle"}
      transition="border-color 0.15s, background-color 0.15s"
      h="full"
      minH={0}
      data-cy="pipeline-stage"
    >
      <Flex align="center" gap="2" ps="2" pe="1" minH="10">
        {select && items.length ? (
          <Checkbox
            size="sm"
            colorPalette="brand"
            checked={
              picked === items.length ? true : picked ? "indeterminate" : false
            }
            onCheckedChange={() => select?.(items)}
            inputProps={{
              "aria-label": t("bulk.selectStage", {
                name: stage.name,
                count: items.length,
              }),
            }}
          />
        ) : null}
        <TagDot color={stage.color} />
        <Text
          minW={0}
          fontSize="sm"
          fontWeight="semibold"
          color="text.primary"
          truncate
        >
          {stage.name}
        </Text>
        <Flex
          align="center"
          justify="center"
          minW="5"
          h="5"
          px="1.5"
          borderRadius="full"
          borderWidth="1px"
          borderColor="border.subtle"
          bg="bg.surface"
          fontSize="2xs"
          fontWeight="semibold"
          color="text.secondary"
          fontVariantNumeric="tabular-nums"
          position="relative"
          data-cy="pipeline-stage-count"
        >
          <span aria-hidden>{count ?? 0}</span>
          <VisuallyHidden>
            {t("deals.total", { count: count ?? 0 })}
          </VisuallyHidden>
        </Flex>
        {fixed && FixedIcon ? (
          <Flex
            align="center"
            gap="1"
            h="5"
            px="1.5"
            borderRadius="md"
            bg="bg.emphasized"
            fontSize="2xs"
            fontWeight="medium"
            color="text.muted"
            title={fixed.title}
          >
            <Icon boxSize="2.5" aria-hidden>
              <FixedIcon />
            </Icon>
            {fixed.label}
          </Flex>
        ) : null}
        <Flex flex="1" />
        {onAdd ? (
          <IconButton
            aria-label={t("deals.addTo", { stage: stage.name })}
            size="xs"
            variant="ghost"
            color="text.muted"
            onClick={() => onAdd(stage)}
            data-cy="pipeline-stage-add-deal"
          >
            <FiPlus />
          </IconButton>
        ) : null}
      </Flex>
      <Stack
        ref={setList}
        {...refreshFeedback(column.isPlaceholderData)}
        position="relative"
        gap="2"
        overflowY="auto"
        minH={0}
        flex="1"
        px="0.5"
        pb={selectedIds?.size ? "20" : "1"}
        data-window-active={ready}
        data-stage-list={stage.id}
      >
        <SortableContext items={items} strategy={keepInPlace}>
          {!ready ? null : phase !== "ready" ? (
            <DelayedSkeleton phase={phase}>
              <Stack gap="2">
                <Skeleton h="20" borderRadius="10px" />
                <Skeleton h="20" borderRadius="10px" />
              </Stack>
            </DelayedSkeleton>
          ) : column.isError && deals.length === 0 ? (
            <Stack gap="2" align="center" py="6" px="2" role="alert">
              <Text fontSize="xs" color="text.muted" textAlign="center">
                {t("deals.columnError")}
              </Text>
              <Button
                size="xs"
                variant="outline"
                onClick={() => void column.refetch()}
              >
                {t("error.retry")}
              </Button>
            </Stack>
          ) : deals.length === 0 && isTarget ? (
            <DropShadow height={dragHeight} />
          ) : deals.length === 0 ? (
            <EmptyState
              size="xs"
              icon={isFiltered ? FiSearch : undefined}
              title={
                isFiltered ? t("deals.emptyFiltered") : t("board.emptyStage")
              }
            />
          ) : (
            <>
              {virtual
                ? list && (
                    <Virtuoso
                      {...initialPosition}
                      customScrollParent={list}
                      data={deals}
                      style={{ flexShrink: 0 }}
                      defaultItemHeight={110}
                      increaseViewportBy={200}
                      computeItemKey={(_, deal) => deal.id}
                      itemContent={(_, deal) => (
                        <Box pb="2" minH="1px">
                          {renderCard(deal)}
                        </Box>
                      )}
                    />
                  )
                : deals.map(renderCard)}
              {shadowAtEnd ? <DropShadow height={dragHeight} /> : null}
            </>
          )}
        </SortableContext>
        {ready && phase === "ready" && column.hasNextPage ? (
          <LoadMoreFooter
            failed={column.isFetchNextPageError}
            retryAt={retryDeadline(column)}
            isLoading={column.isFetching || column.isPlaceholderData}
            onLoadMore={() => void column.fetchNextPage()}
          />
        ) : null}
        {onAdd && ready && phase === "ready" ? (
          <Button
            size="sm"
            variant="ghost"
            color="text.muted"
            fontWeight="normal"
            flexShrink={0}
            _hover={{ bg: "bg.emphasized", color: "text.primary" }}
            // The list scrolls and clips: the ring is drawn inside the button.
            _focusVisible={{
              outline: "2px solid",
              outlineColor: "border.focus",
              outlineOffset: "-2px",
            }}
            onClick={() => onAdd(stage)}
            data-cy="pipeline-stage-add-bottom"
          >
            <FiPlus aria-hidden />
            {t("deals.add")}
          </Button>
        ) : null}
      </Stack>
    </Stack>
  );
});

/** Where the dragged card would land: a hollow of its height that opens
 *  between the cards (or on top, or at the bottom). */
function DropShadow({ height }: { height: number }) {
  const reduced = useReducedMotion();
  const node = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (reduced || !node.current) return undefined;
    const tween = gsap.fromTo(
      node.current,
      { height: 0, opacity: 0 },
      { height, opacity: 1, duration: 0.2, ease: "power2.out" },
    );
    return () => {
      tween.revert();
    };
  }, [height, reduced]);
  return (
    <Box
      ref={node}
      aria-hidden
      flexShrink={0}
      h={`${height}px`}
      borderRadius="xl"
      borderWidth="1.5px"
      borderStyle="dashed"
      borderColor="border.strong"
      bg="bg.emphasized"
      boxShadow="inset 0 2px 6px {colors.border.subtle}"
      data-cy="pipeline-drop-shadow"
    />
  );
}
