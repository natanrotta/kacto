import { Box, Flex, HStack, Icon, SimpleGrid, Text } from "@chakra-ui/react";

import { Notice } from "@/design-system/feedback/Notice";
import { preparedPercent } from "@/shared/hooks/useBackgroundWork";
import { ProgressBar } from "@/design-system/feedback/ProgressBar";

import { useContactImportProgressStepController } from "@/modules/contacts/hooks/useContactImportProgressStepController";
import type { ContactImportProgressStepProps } from "@/modules/contacts/hooks/useContactImportProgressStepController";

const COUNTERS = ["created", "updated", "skipped", "failed"] as const;

/** An import as it runs, or how it ended. */
export function ContactImportProgressStep(
  props: ContactImportProgressStepProps,
) {
  const {
    t,
    counters,
    totalRows,
    errorCode,
    done,
    isDone,
    isFailed,
    isCanceled,
    isRunning,
    format,
    header,
  } = useContactImportProgressStepController(props);

  const pct = preparedPercent(done, totalRows);
  return (
    <Flex
      direction="column"
      gap={5}
      align="stretch"
      data-cy="contact-import-progress"
    >
      <HStack gap={3}>
        <Icon as={header.icon} boxSize={6} color={header.color} />
        <Text fontSize="lg" fontWeight="500" color="text.primary">
          {header.title}
        </Text>
      </HStack>

      {isFailed ? (
        <Notice tone="error">
          {t(`import.progress.errors.${errorCode ?? "default"}`, {
            defaultValue: t("import.progress.errors.default"),
          })}
        </Notice>
      ) : isCanceled ? null : (
        <Box>
          {isRunning && pct === null ? (
            <Text role="status">{t("queue.saving")}</Text>
          ) : (
            <ProgressBar
              value={isDone ? 1 : (pct ?? 0) / 100}
              tone={isDone ? "success" : "info"}
              ariaLabel={t("import.progress.barLabel")}
            />
          )}
          <Text mt={2} fontSize="sm" color="text.muted">
            {t("import.progress.rowsDone", {
              done: format(done),
              total: format(totalRows),
            })}
          </Text>
        </Box>
      )}

      <SimpleGrid columns={{ base: 2, sm: 4 }} gap={3}>
        {COUNTERS.map((key) => (
          <Box
            key={key}
            bg="bg.muted"
            borderRadius="md"
            px={3}
            py={2}
            borderWidth="1px"
            borderColor="border.default"
            data-cy={`contact-import-counter-${key}`}
          >
            <Text fontSize="xs" color="text.muted" textTransform="uppercase">
              {t(`import.progress.counters.${key}`)}
            </Text>
            <Text fontSize="lg" fontWeight="600" color="text.primary">
              {format(counters[key])}
            </Text>
          </Box>
        ))}
      </SimpleGrid>

      {isRunning ? (
        <Text fontSize="sm" color="text.muted">
          {t("import.progress.closeHint")}
        </Text>
      ) : null}
    </Flex>
  );
}
