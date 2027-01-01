import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase, refreshFeedback } from "@/design-system/motion";
import { memo } from "react";
import {
  Box,
  Button,
  Flex,
  Icon,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
import type { AccountEventDTO } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";

import {
  activityActor,
  activityDeal,
  activityText,
} from "@/modules/activity/utils/activityText";
import { AiActionModal } from "@/modules/ai-actions";
import {
  FiFileText,
  FiClock,
  FiExternalLink,
} from "@/design-system/foundations/icons";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { Timeline } from "@/design-system/data/Timeline";

import { useActivityTimelineController } from "@/modules/activity/hooks/useActivityTimelineController";
import type { ActivityTimelineProps } from "@/modules/activity/hooks/useActivityTimelineController";

const SKELETON_LINES = ["70%", "55%", "62%", "48%"];

/**
 * What happened to a contact or a deal, the newest first, on a timeline by
 * day: what, who (the user, an agent, Kacto CRM or the contact) and when. A line
 * that came from an agent's action opens that action over it.
 */
export function ActivityTimeline(props: ActivityTimelineProps) {
  const {
    query,
    emptyDescription,
    showsDeals,
    t,
    wait,
    actionId,
    setActionId,
    canViewAction,
    action,
  } = useActivityTimelineController(props);
  const phase = useLoadingPhase(query.isPending);

  if (phase !== "ready") {
    return (
      <DelayedSkeleton phase={phase}>
        <Stack gap="4" aria-hidden data-cy="activity-loading">
          {SKELETON_LINES.map((width) => (
            <Flex key={width} gap="3" align="center">
              <Skeleton boxSize="26px" borderRadius="full" flexShrink={0} />
              <Stack gap="1.5" flex="1">
                <Skeleton h="3.5" w={width} />
                <Skeleton h="3" w="32%" />
              </Stack>
            </Flex>
          ))}
        </Stack>
      </DelayedSkeleton>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Stack gap="2" align="flex-start">
        <Text fontSize="sm" color="text.muted">
          {t("loadError")}
        </Text>
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={wait || query.isFetching}
          onClick={() => void query.refetch()}
        >
          {t("retry")}
        </Button>
      </Stack>
    );
  }
  const { events, notes } = query.data;
  if (events.length === 0) {
    return (
      <EmptyState
        size="sm"
        icon={FiClock}
        title={t("empty.title")}
        description={emptyDescription}
      />
    );
  }
  return (
    <>
      <Box {...refreshFeedback(!!query.isPlaceholderData)}>
        <Timeline
          dataCy="activity-timeline"
          items={events.map((event) => {
            const note =
              event.type === "deal.note_added"
                ? notes?.[event.payload.noteId]
                : undefined;
            const author = activityActor(event, t);
            const deal = showsDeals ? activityDeal(event, t) : null;
            return {
              id: event.id,
              at: event.occurredAt,
              dataCy: "activity-event",
              content: activityText(event, t),
              detail: note ? (
                <Text
                  data-cy="activity-note"
                  whiteSpace="pre-wrap"
                  overflowWrap="anywhere"
                  px="3"
                  py="2.5"
                  fontSize="sm"
                  lineHeight="1.6"
                  borderRadius="lg"
                  borderWidth="1px"
                  borderColor="border.subtle"
                  bg="bg.subtle"
                >
                  {note}
                </Text>
              ) : undefined,
              meta: (
                <>
                  {note ? (
                    <Box
                      as="span"
                      color="text.primary"
                      fontWeight="semibold"
                      fontSize="sm"
                    >
                      {author}
                    </Box>
                  ) : (
                    author
                  )}
                  {deal ? ` · ${deal}` : null}
                </>
              ),
              marker:
                event.type === "deal.note_added" ? <NoteMarker /> : undefined,
              tone: eventTone(event.type),
              aside:
                canViewAction && event.aiActionId ? (
                  <ViewActionButton
                    actionId={event.aiActionId}
                    isOpening={
                      actionId === event.aiActionId && action.isLoading
                    }
                    onOpenAction={setActionId}
                  />
                ) : undefined,
            };
          })}
        />
      </Box>
      {canViewAction && actionId && action.data ? (
        <AiActionModal action={action.data} onClose={() => setActionId(null)} />
      ) : null}
    </>
  );
}

function eventTone(type: AccountEventDTO["type"]) {
  if (type === "deal.won") return "status.success.fg";
  if (type === "deal.lost") return "status.error.fg";
  if (type === "deal.stage_moved") return "status.info.fg";
  return "border.strong";
}

function NoteMarker() {
  return (
    <Flex
      as="span"
      align="center"
      justify="center"
      boxSize="full"
      borderRadius="full"
      bg="bg.brand.subtle"
      color="text.brand"
      boxShadow="0 0 0 3px {colors.bg.surface}"
      aria-hidden
    >
      <Icon as={FiFileText} boxSize="3.5" />
    </Flex>
  );
}

interface ViewActionButtonProps {
  actionId: string;
  /** Its action is being read, to be opened. */
  isOpening: boolean;
  /** Must be stable. */
  onOpenAction: (actionId: string) => void;
}

/** A line that came from an agent's action opens that action. */
const ViewActionButton = memo(function ViewActionButton({
  actionId,
  isOpening,
  onOpenAction,
}: ViewActionButtonProps) {
  const { t } = useTranslation("activity");
  return (
    <Button
      type="button"
      size="xs"
      variant="ghost"
      aria-label={t("viewAction")}
      title={t("viewAction")}
      color="text.secondary"
      flexShrink={0}
      loading={isOpening}
      onClick={() => onOpenAction(actionId)}
      data-cy="activity-event-action"
    >
      <Box as="span" hideBelow="md">
        {t("viewAction")}
      </Box>
      <Icon boxSize="3.5" aria-hidden>
        <FiExternalLink />
      </Icon>
    </Button>
  );
});
