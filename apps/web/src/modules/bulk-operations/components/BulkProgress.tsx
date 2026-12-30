import { Box, Button, Flex, Icon, Text } from "@chakra-ui/react";
import { FiClock, FiActivity } from "@/design-system/foundations/icons";
import { ProgressBar } from "@/design-system/feedback/ProgressBar";
import { useBulkProgressController } from "@/modules/bulk-operations/hooks/useBulkProgressController";

export function BulkProgress() {
  const { items, cancel, t } = useBulkProgressController();
  return (
    <>
      {items.map(
        ({
          id,
          title,
          percentage,
          stage,
          detail,
          prepared,
          total,
          canCancel,
        }) => (
          <Box
            as="section"
            key={id}
            aria-label={title}
            bg="bg.surface"
            p={4}
            data-cy="bulk-progress"
          >
            <Flex align="center" gap={2} mb={3}>
              <Icon
                as={percentage === null ? FiClock : FiActivity}
                color="status.info.solid"
              />
              <Text fontWeight="semibold" fontSize="sm" flex={1}>
                {title}
              </Text>
              {total > 0 && (
                <Text
                  fontSize="xs"
                  color="fg.muted"
                  fontVariantNumeric="tabular-nums"
                >
                  {prepared} / {total}
                </Text>
              )}
            </Flex>
            {percentage !== null && (
              <ProgressBar value={percentage / 100} ariaLabel={title} />
            )}
            <Flex
              mt={2}
              justify="space-between"
              align="center"
              gap={2}
              fontSize="xs"
              color="fg.muted"
            >
              <Text role="status">{percentage === null ? stage : detail}</Text>
              {canCancel && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => cancel.mutate(id)}
                  disabled={cancel.isPending}
                  loading={cancel.isPending && cancel.variables === id}
                  aria-label={t("queue.cancelAction", { title })}
                >
                  {t("import.widget.cancel")}
                </Button>
              )}
            </Flex>
          </Box>
        ),
      )}
    </>
  );
}
