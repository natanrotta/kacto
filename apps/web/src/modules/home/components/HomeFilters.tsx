import { useState } from "react";
import { Button, Grid, Flex, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  HOME_MAX_DAYS,
  HOME_WAIT_DAYS,
  type HomeFilters,
  type HomeOverviewDTO,
} from "@kacto/shared-types";
import { DateFieldInput } from "@/design-system/forms/DateFieldInput";
import { SelectField } from "@/design-system/forms/SelectField";
import { AppDrawer } from "@/design-system/overlays/AppDrawer";
import { Tag } from "@/design-system/data/Tag";
import { dayOf, parseDay, startOfDay } from "@/shared/utils/date/dayRange";
import { formatShortDate } from "@/shared/utils/date/date";

type Props = {
  filters: HomeFilters;
  data: HomeOverviewDTO;
  apply: (filters: HomeFilters) => void;
};

export function HomeFiltersDrawer({
  filters,
  data,
  apply,
  onClose,
}: Props & { onClose: () => void }) {
  const { t } = useTranslation("home");
  const [draft, setDraft] = useState(filters);
  const { pipeline, ai } = data;
  const stages = pipeline?.stages ?? [];
  const origins = new Map(stages.map((s) => [s.pipelineId, s.pipelineName]));
  const today = dayOf(new Date());
  const { from, to } = draft;
  const invalid =
    !!(from || to) &&
    (!from ||
      !to ||
      !parseDay(from) ||
      !parseDay(to) ||
      to < from ||
      to > today ||
      Date.parse(to) - Date.parse(from) >= HOME_MAX_DAYS * 86400000);
  return (
    <AppDrawer
      isOpen
      onClose={onClose}
      title={t("filters")}
      size="md"
      footer={
        <>
          <Button variant="ghost" mr="auto" onClick={() => setDraft({})}>
            {t("common:actions.clear")}
          </Button>
          <Button
            disabled={invalid}
            onClick={() => {
              apply(draft);
              onClose();
            }}
          >
            {t("apply")}
          </Button>
        </>
      }
    >
      <Stack gap="6" py="2">
        <Stack gap="2">
          <Text textStyle="sectionTitle">{t("custom")}</Text>
          <Grid
            gap="3"
            templateColumns="repeat(auto-fit,minmax(min(138px,100%),1fr))"
          >
            <DateFieldInput
              label={t("from")}
              max={today}
              value={from ?? ""}
              onChange={(value) => setDraft({ ...draft, from: value ?? "" })}
            />
            <DateFieldInput
              label={t("to")}
              min={from}
              max={today}
              value={to ?? ""}
              onChange={(value) => setDraft({ ...draft, to: value ?? "" })}
            />
          </Grid>
          <Text
            fontSize="xs"
            color={invalid ? "status.error.fg" : "text.muted"}
          >
            {invalid
              ? t("invalidDates", { max: HOME_MAX_DAYS })
              : t("dateScope")}
          </Text>
        </Stack>
        {pipeline && (
          <Stack gap="3">
            <Text textStyle="sectionTitle">{t("deals")}</Text>
            <SelectField
              label={t("origin")}
              value={draft.pipelineId ?? ""}
              onChange={(pipelineId) =>
                setDraft({ ...draft, pipelineId, stageId: undefined })
              }
              options={[
                { value: "", label: t("allOrigins") },
                ...Array.from(origins, ([value, label]) => ({ value, label })),
              ]}
            />
            <SelectField
              label={t("common:assignee.label")}
              value={draft.assignee ?? ""}
              onChange={(assignee) => setDraft({ ...draft, assignee })}
              options={[
                { value: "", label: t("pipeline:deals.assignee.filter.all") },
                { value: "none", label: t("common:assignee.nobody") },
                ...pipeline.owners.map(({ id, name }) => ({
                  value: id,
                  label: name,
                })),
              ]}
            />
            <Text textStyle="sectionTitle" mt="2">
              {t("open")}
            </Text>
            <SelectField
              label={t("stage")}
              value={draft.stageId ?? ""}
              onChange={(stageId) => setDraft({ ...draft, stageId })}
              options={[
                { value: "", label: t("allStages") },
                ...stages
                  .filter(
                    (s) =>
                      !draft.pipelineId || s.pipelineId === draft.pipelineId,
                  )
                  .map((s) => ({
                    value: s.id,
                    label: draft.pipelineId
                      ? s.name
                      : `${s.pipelineName} · ${s.name}`,
                  })),
              ]}
            />
            <SelectField
              label={t("wait")}
              value={draft.minDays ?? ""}
              onChange={(value) =>
                setDraft({
                  ...draft,
                  minDays: HOME_WAIT_DAYS.find((n) => n === value),
                })
              }
              options={[
                { value: "", label: t("anyWait") },
                ...HOME_WAIT_DAYS.map((value) => ({
                  value,
                  label: t("atLeast", { days: value }),
                })),
              ]}
            />
          </Stack>
        )}
        {ai && ai.agents.length > 0 && (
          <Stack gap="3">
            <Text textStyle="sectionTitle">{t("agentScope")}</Text>
            <SelectField
              label={t("aiActions:agents.columns.agent")}
              value={draft.agentId ?? ""}
              onChange={(agentId) => setDraft({ ...draft, agentId })}
              options={[
                { value: "", label: t("allAgents") },
                ...ai.agents.map(({ id, name }) => ({
                  value: id,
                  label: name,
                })),
              ]}
            />
          </Stack>
        )}
      </Stack>
    </AppDrawer>
  );
}

export function ActiveFilters({
  filters,
  data,
  apply,
  reset,
}: Props & { reset: () => void }) {
  const { t } = useTranslation("home");
  const { from, to, pipelineId, stageId, assignee, minDays, agentId } = filters;
  if (!Object.keys(filters).length) return null;
  const date = (day: string) => formatShortDate(startOfDay(day).toISOString());
  const stage = data.pipeline?.stages.find((s) => s.id === stageId);
  const owner = data.pipeline?.owners.find((a) => a.id === assignee);
  const agent = data.ai?.agents.find((a) => a.id === agentId);
  const pipeline = data.pipeline?.stages.find(
    (s) => s.pipelineId === pipelineId,
  );
  return (
    <Flex align="center" gap="2" wrap="wrap">
      {from && to && (
        <Tag
          onRemove={() => apply({ ...filters, from: undefined, to: undefined })}
        >{`${date(from)} – ${date(to)}`}</Tag>
      )}
      {pipelineId && (
        <Tag
          onRemove={() =>
            apply({ ...filters, pipelineId: undefined, stageId: undefined })
          }
        >
          {pipeline?.pipelineName ?? t("origin")}
        </Tag>
      )}
      {assignee && (
        <Tag onRemove={() => apply({ ...filters, assignee: undefined })}>
          {assignee === "none"
            ? t("common:assignee.nobody")
            : [t("common:assignee.label"), owner?.name].join(" · ")}
        </Tag>
      )}
      {stageId && (
        <Tag onRemove={() => apply({ ...filters, stageId: undefined })}>
          {stage?.name ?? t("stage")}
        </Tag>
      )}
      {minDays && (
        <Tag onRemove={() => apply({ ...filters, minDays: undefined })}>
          {t("atLeast", { days: minDays })}
        </Tag>
      )}
      {agentId && (
        <Tag onRemove={() => apply({ ...filters, agentId: undefined })}>
          {[t("aiActions:agents.columns.agent"), agent?.name].join(" · ")}
        </Tag>
      )}
      <Button size="xs" variant="ghost" onClick={reset}>
        {t("clearFilters")}
      </Button>
    </Flex>
  );
}
