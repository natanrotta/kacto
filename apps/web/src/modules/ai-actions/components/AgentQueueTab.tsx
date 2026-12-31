import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import {
  Box,
  Button,
  Flex,
  Icon,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";

import { FiInbox, FiPause, FiPlay } from "@/design-system/foundations/icons";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { Notice } from "@/design-system/feedback/Notice";

import { AgentWorkRow } from "@/modules/ai-actions/components/AgentWorkRow";

import { useAgentQueueTabController } from "@/modules/ai-actions/hooks/useAgentQueueTabController";
import type { AgentQueueTabProps } from "@/modules/ai-actions/hooks/useAgentQueueTabController";

/** "Fila": what waits for the agent, what is with it and how the rest ended.
 *  Pausing acts at once and throws away what waits, so it asks first. */
export function AgentQueueTab(props: AgentQueueTabProps) {
  const {
    agent,
    t,
    active,
    queuePaused,
    works,
    resend,
    updateAgent,
    isPausing,
    setIsPausing,
    rows,
    setPaused,
    closePause,
    handleResend,
  } = useAgentQueueTabController(props);
  const phase = useLoadingPhase(works.isPending);

  return (
    <Stack gap="4" data-cy="agent-queue">
      {!active ? (
        <Notice>{t("agent.queue.agentOff")}</Notice>
      ) : queuePaused ? (
        <Notice
          tone={queuePaused.reason === "manual" ? "warning" : "error"}
          title={t("agent.queue.paused")}
          action={
            <Button
              size="xs"
              variant="outline"
              loading={updateAgent.isPending}
              onClick={() => setPaused(false)}
            >
              <Icon boxSize={3}>
                <FiPlay />
              </Icon>
              {t("agent.queue.resume")}
            </Button>
          }
        >
          {t(`agent.queue.reasons.${queuePaused.reason}`)}
        </Notice>
      ) : (
        <Flex align="center" justify="space-between" gap="4">
          <Text fontSize="sm" color="text.secondary">
            {t("agent.queue.description")}
          </Text>
          <Button
            size="xs"
            variant="outline"
            flexShrink={0}
            onClick={() => setIsPausing(true)}
          >
            <Icon boxSize={3}>
              <FiPause />
            </Icon>
            {t("agent.queue.pause")}
          </Button>
        </Flex>
      )}

      {works.isError && works.data ? (
        <Notice tone="warning">{t("agent.queue.stale")}</Notice>
      ) : null}

      {phase !== "ready" ? (
        <DelayedSkeleton phase={phase}>
          <Stack gap="3" aria-hidden>
            <Skeleton h="14" />
            <Skeleton h="14" />
            <Skeleton h="14" />
          </Stack>
        </DelayedSkeleton>
      ) : works.isError && !works.data ? (
        <Notice
          tone="error"
          action={
            <Button
              size="xs"
              variant="outline"
              loading={works.isFetching}
              onClick={() => void works.refetch()}
            >
              {t("common:actions.retry")}
            </Button>
          }
        >
          {t("agent.queue.error")}
        </Notice>
      ) : rows.length === 0 ? (
        <EmptyState
          size="sm"
          icon={FiInbox}
          title={t("agent.queue.empty.title")}
          description={t("agent.queue.empty.description")}
        />
      ) : (
        <Box>
          <Box as="ul" listStyleType="none" aria-label={t("agent.tabs.queue")}>
            {rows.map((work) => (
              <AgentWorkRow
                key={work.id}
                agentId={agent.id}
                work={work}
                onResend={handleResend}
                isResending={resend.isPending && resend.variables === work.id}
                isResendDisabled={
                  !active || queuePaused !== null || resend.isPending
                }
              />
            ))}
          </Box>
          {works.hasNextPage ? (
            <Button
              mt="2"
              size="xs"
              variant="outline"
              loading={works.isFetchingNextPage}
              onClick={() => void works.fetchNextPage()}
            >
              {t("list.loadMore")}
            </Button>
          ) : null}
        </Box>
      )}

      <ConfirmDialog
        isOpen={isPausing}
        onClose={closePause}
        onConfirm={() => setPaused(true)}
        title={t("agent.queue.pauseConfirm.title")}
        description={t("agent.queue.pauseConfirm.description")}
        confirmLabel={t("agent.queue.pause")}
        isLoading={updateAgent.isPending}
        isDanger
      />
    </Stack>
  );
}
