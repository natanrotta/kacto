import { Box, Flex, Icon, Text } from "@chakra-ui/react";
import { FiClock, FiActivity } from "@/design-system/foundations/icons";
import { ProgressBar } from "@/design-system/feedback/ProgressBar";

import { useBulkProgressController } from "@/modules/bulk-operations/hooks/useBulkProgressController";

export function BulkProgress() {
  const { progress } = useBulkProgressController();

  if (!progress) return null;
  const { op, waiting, title, t, pending } = progress;
  return (
    <Box
      as="section"
      aria-label={title}
      w={{ base: "calc(100vw - 24px)", sm: "340px" }}
      bg="bg.surface"
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="xl"
      boxShadow="shadow.toast"
      p={4}
      data-cy="bulk-progress"
    >
      <Flex align="center" gap={2} mb={3}>
        <Icon as={waiting ? FiClock : FiActivity} color="status.info.solid" />
        <Text fontWeight="semibold" fontSize="sm" flex={1}>
          {title}
        </Text>
        <Text fontSize="xs" color="fg.muted" fontVariantNumeric="tabular-nums">
          {op.processed} / {op.total}
        </Text>
      </Flex>
      <ProgressBar value={op.processed / op.total} ariaLabel={title} />
      <Flex
        mt={2}
        justify="space-between"
        fontSize="xs"
        color="fg.muted"
        role="status"
      >
        <Text>
          {t(
            waiting
              ? op.status === "retrying"
                ? "queue.retrying"
                : "queue.queued"
              : "queue.running",
            { attempt: op.attempts },
          )}
        </Text>
        {pending.length > 1 && (
          <Text>{t("queue.waiting", { total: pending.length - 1 })}</Text>
        )}
      </Flex>
    </Box>
  );
}
