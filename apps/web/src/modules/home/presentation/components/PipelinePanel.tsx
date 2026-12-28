import { memo } from "react";
import { Box, chakra, Flex, Grid, Icon, Text } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  STAGE_AGE_DAYS,
  type HomeDealDTO,
  type HomeFilters,
  type HomeOverviewDTO,
  type HomeStageDTO,
} from "@pingo/shared-types";
import { tagColorToken } from "@/modules/contacts";
import {
  ContactAvatar,
  daysInStage,
  pipelinePath,
  stageAge,
  stageAgeTone,
} from "@/modules/pipeline";
import { FiChevronRight, FiKanban } from "@/shared/components/icons";
import { AssigneeAvatar } from "@/shared/components/ui/AssigneeAvatar";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { InlineSelect } from "@/shared/components/ui/InlineSelect";
import { Panel } from "@/shared/components/ui/Panel";
import { StatusBadge } from "@/shared/components/ui/StatusBadge";
import { formatDateTime } from "@/shared/utils/date";
import { formatCents, formatCentsCompact } from "@/shared/utils/money";
import { PanelLink } from "./PanelLink";

const Row = chakra(Link);
type Pipeline = NonNullable<HomeOverviewDTO["pipeline"]>;

export function PipelinePanel({
  pipeline,
  filters,
  apply,
}: {
  pipeline: Pipeline;
  filters: HomeFilters;
  apply: (filters: HomeFilters) => void;
}) {
  const { t, i18n } = useTranslation("home");
  const origins = new Map(
    pipeline.stages.map((s) => [s.pipelineId, s.pipelineName]),
  );
  const origin = filters.pipelineId ?? "";
  const stages = pipeline.stages.filter(
    (s) =>
      (!origin || s.pipelineId === origin) &&
      (!filters.stageId || filters.stageId === s.id) &&
      s.count > 0,
  );
  const byId = new Map(stages.map((s) => [s.id, s]));
  const oldest = pipeline.oldest.filter((d) => byId.has(d.stageId));
  const number = new Intl.NumberFormat(i18n.language);
  const total = (key: "warning" | "critical" | "valueCents") =>
    stages.reduce((sum, s) => sum + (s[key] ?? 0), 0);
  const warning = total("warning");
  const critical = total("critical");
  const boardId =
    origin || pipeline.stages.find((s) => s.id === filters.stageId)?.pipelineId;
  const to = pipelinePath(boardId);
  const multiple = origins.size > 1 && !origin;
  const open = pipeline.open;

  return (
    <Grid
      templateColumns={{
        base: "minmax(0,1fr)",
        lg: open ? "repeat(2,minmax(0,1fr))" : "minmax(0,1fr)",
      }}
      gap={{ base: 4, md: 5, xl: 6 }}
      fontVariantNumeric="tabular-nums"
    >
      <Panel
        title={t("common:nav.pipeline")}
        actions={
          <>
            {origins.size > 1 && (
              <InlineSelect
                variant="menu"
                ariaLabel={t("origin")}
                value={origin}
                onChange={(pipelineId) =>
                  apply({ ...filters, pipelineId, stageId: undefined })
                }
                options={[
                  { value: "", label: t("allOrigins") },
                  ...Array.from(origins, ([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
              />
            )}
            <PanelLink to={to} label={t("viewPipeline")} />
          </>
        }
      >
        <Row
          to={boardId ? `${to}?status=OPEN&sort=longestInStage` : to}
          display="flex"
          gap="3"
          px={{ base: 4, md: 5 }}
          py="5"
          alignItems="baseline"
          flexWrap="wrap"
          color="text.secondary"
          _hover={{ color: "text.brand" }}
          focusRing="inside"
        >
          <Text as="span" fontSize="sm">
            {t("open")}
          </Text>
          <Text
            as="span"
            color="text.primary"
            fontWeight="semibold"
            fontSize="xl"
          >
            {number.format(open)}
          </Text>
          {open > 0 && (
            <Text
              as="span"
              ml="auto"
              color="text.primary"
              fontWeight="semibold"
              fontSize="xl"
            >
              {stages.some((s) => s.valueCents !== null)
                ? formatCents(total("valueCents"))
                : t("noValue")}
            </Text>
          )}
        </Row>
        {!open ? (
          <EmptyState size="xs" title={t("noOpen")} icon={FiKanban} />
        ) : (
          <Flex
            direction="column"
            flex="1"
            maxH="330px"
            overflowY="auto"
            pb="3"
            role="group"
            aria-label={t("byStage")}
          >
            {stages.map((stage) => (
              <StageRow
                key={stage.id}
                stage={stage}
                multiple={multiple}
                open={open}
                selected={filters.stageId === stage.id}
                onSelect={() =>
                  apply({
                    ...filters,
                    stageId:
                      filters.stageId === stage.id ? undefined : stage.id,
                  })
                }
              />
            ))}
          </Flex>
        )}
      </Panel>
      {open > 0 && (
        <Panel
          title={t("longest")}
          actions={
            <>
              <StatusBadge
                status={warning ? "warning" : "neutral"}
                hideDot
                label={t("warningAge", {
                  from: STAGE_AGE_DAYS.warning,
                  to: STAGE_AGE_DAYS.critical - 1,
                  total: number.format(warning),
                })}
              />
              <StatusBadge
                status={critical ? "error" : "neutral"}
                hideDot
                label={t("criticalAge", {
                  from: STAGE_AGE_DAYS.critical,
                  total: number.format(critical),
                })}
              />
            </>
          }
          wrapActions
        >
          {oldest.map((deal) => (
            <WaitingDeal
              key={deal.id}
              deal={deal}
              stage={byId.get(deal.stageId)!}
              multiple={multiple}
              now={Date.parse(pipeline.asOf)}
            />
          ))}
        </Panel>
      )}
    </Grid>
  );
}

const StageRow = memo(function StageRow({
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

const WaitingDeal = memo(function WaitingDeal({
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
