import { useState } from "react";
import { Box, Button, Flex, SimpleGrid, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { EventOperations } from "@pingo/shared-types";
import {
  FiChevronDown,
  FiChevronUp,
  FiClock,
  FiRefreshCw,
  FiCheckCircle,
  FiAlertCircle,
} from "@/design-system/foundations/icons";
import { ToneTile } from "@/design-system/layout/ToneTile";

const overview = [
  ["pending", FiClock, "info"],
  ["retry", FiRefreshCw, "warning"],
  ["confirmed24h", FiCheckCircle, "success"],
  ["failed24h", FiAlertCircle, "error"],
] as const;
const details = [
  "ready",
  "sending",
  "blocked",
  "overdue",
  "suspended",
  "scheduled",
  "unpublished",
  "deviceLag",
  "overdueBatches",
  "awaitingConfirmation",
  "accepted24h",
  "interrupted24h",
  "quarantined24h",
  "waitingInput",
  "inboxFailures24h",
] as const;

export function EventSummary({
  counts,
  oldest,
}: {
  counts: EventOperations["counts"];
  oldest: string | null;
}) {
  const { t } = useTranslation("webhooks");
  const [expanded, setExpanded] = useState(false);
  return (
    <Box px="4" py="4" borderBottomWidth="1px" borderColor="border.subtle">
      <SimpleGrid columns={{ base: 2, lg: 4 }} gap="4">
        {overview.map(([key, icon, tone]) => (
          <Flex align="center" gap="2.5" key={key}>
            <Box display={{ base: "none", md: "block" }}>
              <ToneTile icon={icon} tone={tone} />
            </Box>
            <Box>
              <Text fontSize="xs" color="text.muted">
                {t(`ops.stats.${key}`)}
              </Text>
              <Text
                fontSize="xl"
                fontWeight="semibold"
                fontVariantNumeric="tabular-nums"
              >
                {counts[key]}
              </Text>
            </Box>
          </Flex>
        ))}
      </SimpleGrid>
      <Flex wrap="wrap" align="center" gap="2" mt="3">
        {oldest && (
          <Text color="text.muted" fontSize="xs">
            {t("ops.oldest", { date: oldest })}
          </Text>
        )}
        <Button
          size="xs"
          variant="ghost"
          ms="auto"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {t(expanded ? "ops.hideMetrics" : "ops.showMetrics")}
          {expanded ? <FiChevronUp /> : <FiChevronDown />}
        </Button>
      </Flex>
      {expanded && (
        <SimpleGrid
          as="dl"
          mt="3"
          columns={{ base: 1, md: 2, xl: 3 }}
          columnGap="6"
        >
          {details.map((key) => (
            <Flex
              key={key}
              gap="2"
              py="2"
              borderTopWidth="1px"
              borderColor="border.subtle"
              align="center"
              justify="space-between"
            >
              <Text as="dt" fontSize="xs" color="text.secondary">
                {t(`ops.stats.${key}`)}
              </Text>
              <Text
                as="dd"
                fontSize="sm"
                fontWeight="medium"
                fontVariantNumeric="tabular-nums"
              >
                {counts[key]}
              </Text>
            </Flex>
          ))}
        </SimpleGrid>
      )}
    </Box>
  );
}
