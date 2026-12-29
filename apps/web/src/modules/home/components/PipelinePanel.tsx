import { Flex, Grid, Text } from "@chakra-ui/react";

import { STAGE_AGE_DAYS, type HomeFilters } from "@kacto/shared-types";

import { FiKanban } from "@/design-system/foundations/icons";

import { EmptyState } from "@/design-system/feedback/EmptyState";
import { InlineSelect } from "@/design-system/forms/InlineSelect";
import { Panel } from "@/design-system/layout/Panel";
import { StatusBadge } from "@/design-system/data/StatusBadge";

import { formatCents } from "@/shared/utils/currency/money";
import { PanelLink } from "@/modules/home/components/PanelLink";
import { usePipelinePanelController } from "@/modules/home/hooks/usePipelinePanelController";
import type { Pipeline } from "@/modules/home/hooks/usePipelinePanelController";
import { Row, StageRow, WaitingDeal } from "./PipelineRows";

export function PipelinePanel(props: {
  pipeline: Pipeline;
  filters: HomeFilters;
  apply: (filters: HomeFilters) => void;
}) {
  const {
    pipeline,
    filters,
    apply,
    t,
    origins,
    origin,
    stages,
    byId,
    oldest,
    number,
    total,
    warning,
    critical,
    boardId,
    to,
    multiple,
    open,
  } = usePipelinePanelController(props);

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
