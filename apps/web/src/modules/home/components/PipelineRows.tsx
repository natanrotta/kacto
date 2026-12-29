import { memo } from "react";
import { Box, chakra, Flex, Icon, Text } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  STAGE_AGE_DAYS,
  type HomeDealDTO,
  type HomeStageDTO,
} from "@kacto/shared-types";
import { tagColorToken } from "@/modules/contacts";
import {
  ContactAvatar,
  daysInStage,
  pipelinePath,
  stageAge,
  stageAgeTone,
} from "@/modules/pipeline";
import { FiChevronRight } from "@/design-system/foundations/icons";
import { AssigneeAvatar } from "@/entities/assignees/AssigneeAvatar";

import { StatusBadge } from "@/design-system/data/StatusBadge";
import { formatDateTime } from "@/shared/utils/date/date";
import { formatCents, formatCentsCompact } from "@/shared/utils/currency/money";

export const Row = chakra(Link);

export const StageRow = memo(function StageRow({
  stage,
  multiple,
  open,
  selected,
  onSelect,
}: {
  stage: HomeStageDTO;
  multiple: boolean;
  open: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t, i18n } = useTranslation("home");
  const waiting = stage.warning + stage.critical;
  return (
    <chakra.button
      type="button"
      display="grid"
      aria-pressed={selected}
      onClick={onSelect}
      textAlign="start"
      cursor="pointer"
      focusRing="inside"
      _hover={{ bg: "bg.hover" }}
      _pressed={{ bg: "bg.hover" }}
      alignItems="center"
      gap="3"
      minH="60px"
      flex="1 0 auto"
      px={{ base: 4, md: 5 }}
      py="2"
      fontSize="sm"
      gridTemplateColumns={{
        base: "minmax(0, 1.4fr) minmax(0, 1fr) auto",
        sm: "minmax(0, 1.6fr) minmax(0, 2fr) auto minmax(84px, 1fr)",
      }}
    >
      <Box minW={0}>
        <Text color="text.primary" truncate title={stage.name}>
          {stage.name}
        </Text>
        {multiple && (
          <Text
            color="text.muted"
            fontSize="xs"
            truncate
            title={stage.pipelineName}
          >
            {stage.pipelineName}
          </Text>
        )}
        <Text hideFrom="sm" color="text.muted" fontSize="xs">
          {stage.valueCents !== null && formatCentsCompact(stage.valueCents)}
        </Text>
      </Box>
      <Box>
        <Box
          bg="bg.hover"
          h="1.5"
          borderRadius="full"
          overflow="hidden"
          aria-hidden
        >
          <Box
            h="full"
            bg={tagColorToken(stage.color)}
            borderRadius="full"
            w={`${(stage.count / open) * 100}%`}
            minW={stage.count ? "2px" : 0}
          />
        </Box>
        {waiting > 0 && (
          <Text
            mt="1"
            color={stage.critical ? "status.error.fg" : "status.warning.fg"}
            fontSize="xs"
          >
            {t("waiting", {
              total: waiting.toLocaleString(i18n.language),
              days: STAGE_AGE_DAYS.warning,
            })}
          </Text>
        )}
      </Box>
      <Text
        textAlign="right"
        color="text.primary"
        minW="6"
        fontWeight="semibold"
      >
        {stage.count.toLocaleString(i18n.language)}
      </Text>
      <Text
        hideBelow="sm"
        textAlign="right"
        color="text.secondary"
        truncate
        title={
          stage.valueCents !== null ? formatCents(stage.valueCents) : undefined
        }
      >
        {stage.valueCents === null ? "—" : formatCentsCompact(stage.valueCents)}
      </Text>
    </chakra.button>
  );
});

export const WaitingDeal = memo(function WaitingDeal({
  deal,
  stage,
  multiple,
  now,
}: {
  deal: HomeDealDTO;
  stage: HomeStageDTO;
  multiple: boolean;
  now: number;
}) {
  const { t } = useTranslation("home");
  const days = daysInStage(deal.enteredAt, now);
  const tone = stageAgeTone(days);
  const age = stageAge(deal.enteredAt, now);
  const context = multiple
    ? `${stage.pipelineName} · ${stage.name}`
    : stage.name;
  return (
    <Row
      to={`${pipelinePath(stage.pipelineId)}?${new URLSearchParams({ deal: deal.id })}`}
      display="flex"
      alignItems="center"
      gap={{ base: 2, md: 3 }}
      minH="72px"
      px={{ base: 4, md: 5 }}
      py="3"
      _notLast={{ borderBottomWidth: "1px", borderColor: "border.subtle" }}
      _hover={{ bg: "bg.hover" }}
      focusRing="inside"
    >
      <ContactAvatar
        size="sm"
        name={deal.contactName}
        avatarRef={deal.avatarRef}
      />
      <Box flex="1" minW="0" lineHeight="1.6">
        <Text
          color="text.primary"
          fontWeight="medium"
          fontSize="sm"
          truncate
          title={deal.contactName}
        >
          {deal.contactName}
        </Text>
        <Flex gap="1.5" align="center">
          <Text color="text.muted" fontSize="xs" lineClamp={2} title={context}>
            {context}
          </Text>
        </Flex>
      </Box>
      <Flex
        hideBelow="sm"
        w={{ base: "auto", "2xl": "25%" }}
        gap="1.5"
        align="center"
        title={
          deal.assignee
            ? t("common:assignee.current", { name: deal.assignee.name })
            : t("common:assignee.nobody")
        }
      >
        <AssigneeAvatar
          assignee={deal.assignee}
          size={20}
          name={deal.assignee?.name ?? t("common:assignee.nobody")}
        />
        <Text hideBelow="2xl" truncate color="text.muted" fontSize="xs">
          {deal.assignee?.name ?? t("common:assignee.nobody")}
        </Text>
      </Flex>
      <Box hideBelow="sm" textAlign="right" w="16%">
        {deal.valueCents !== null && (
          <Text
            fontSize="sm"
            color="text.secondary"
            title={formatCents(deal.valueCents)}
          >
            {formatCentsCompact(deal.valueCents)}
          </Text>
        )}
      </Box>
      <Flex minW={{ base: "12", sm: "16" }} justify="end">
        <StatusBadge
          hideDot
          title={formatDateTime(deal.enteredAt)}
          status={
            tone === "danger"
              ? "error"
              : tone === "accent"
                ? "warning"
                : "neutral"
          }
          label={
            days
              ? t("ageDays", { count: days })
              : t(`pipeline:deals.ageShort.${age.unit}`, { count: age.count })
          }
        />
      </Flex>
      <Icon boxSize="3.5" color="text.muted">
        <FiChevronRight />
      </Icon>
    </Row>
  );
});
