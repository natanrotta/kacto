import { FieldFilterButton } from "@/modules/custom-fields";
import { memo, useMemo } from "react";
import { Box, Flex, Icon, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  DEAL_SORTS,
  DEAL_STATUSES,
  type AgentRefDTO,
  type FieldFilterDTO,
} from "@kacto/shared-types";
import { TagsFilterMenu } from "@/modules/contacts";
import type {
  Pipeline,
  DealSort,
  PipelineBoard,
  PipelineStage,
} from "@/modules/pipeline/domain/entities/Pipeline";
import type {
  AssigneeChoice,
  StatusFilter,
} from "@/modules/pipeline/utils/boardFilters";
import {
  FiArrowDown,
  FiArrowUp,
  FiArrowUpDown,
  FiCircleDot,
  FiGrip,
  FiUserRound,
} from "@/design-system/foundations/icons";
import { AssigneeAvatar } from "@/entities/assignees/AssigneeAvatar";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { FilterMenu } from "@/design-system/navigation/FilterMenu";
import { PipelineSettingsMenu } from "./PipelineSettingsMenu";

interface BoardToolbarProps {
  stages: PipelineStage[];
  fields?: FieldFilterDTO;
  onFieldsChange: (fields?: FieldFilterDTO) => void;
  search: string;
  onSearchChange: (value: string) => void;
  onAgentsOpen?: (open: boolean) => void;
  tagIds: readonly string[];
  onToggleTag: (tagId: string) => void;
  onClearTags: () => void;
  status: StatusFilter;
  onStatusChange: (status: StatusFilter) => void;
  /** The agents a deal can be with (the active ones). */
  agents: readonly AgentRefDTO[];
  /** The illustration of the session's user, on the option of its deals. */
  userAvatarRef?: string | null;
  assignee: AssigneeChoice;
  onAssigneeChange: (assignee: AssigneeChoice) => void;
  sort: DealSort;
  onSortChange: (sort: DealSort) => void;
  counts: PipelineBoard | undefined;
  /** The gear at the end: the origin's stages and webhooks. */
  pipeline?: Pipeline;
  onEditStages?: () => void;
  onOpenWebhooks?: () => void;
}

/** The dot of each status in the menu: blue open, green won, red lost. */
const STATUS_TONES = { OPEN: "info", WON: "success", LOST: "error" } as const;

const SORT_ICONS = {
  manual: [FiGrip, "status.info.fg"],
  longestInStage: [FiArrowUp, "status.warning.fg"],
  shortestInStage: [FiArrowDown, "status.success.fg"],
} as const;

/** Above the board: the search, the tags, the status, the assignee, the
 *  order and, at the end, how many deals match, open, won and lost, and the
 *  gear of the origin's settings. */
export const BoardToolbar = memo(function BoardToolbar({
  stages,
  fields,
  onFieldsChange,
  search,
  onSearchChange,
  onAgentsOpen,
  tagIds,
  onToggleTag,
  onClearTags,
  status,
  onStatusChange,
  agents,
  userAvatarRef,
  assignee,
  onAssigneeChange,
  sort,
  onSortChange,
  counts,
  pipeline,
  onEditStages,
  onOpenWebhooks,
}: BoardToolbarProps) {
  const { t } = useTranslation("pipeline");
  const { t: tc } = useTranslation("common");
  const assigneeOptions = useMemo(
    () => [
      { value: "all", label: t("deals.assignee.filter.all") },
      {
        value: "user",
        label: t("deals.assignee.filter.user"),
        icon: (
          <AssigneeAvatar
            assignee={{ type: "user", avatarRef: userAvatarRef }}
            size={16}
          />
        ),
      },
      {
        value: "none",
        label: tc("assignee.nobody"),
        icon: <AssigneeAvatar assignee={null} size={16} />,
      },
      ...agents.map((agent) => ({
        value: agent.id,
        label: agent.name,
        icon: (
          <AssigneeAvatar
            assignee={{ type: "agent", color: agent.color }}
            size={16}
          />
        ),
      })),
    ],
    [agents, userAvatarRef, t, tc],
  );
  const statusOptions = useMemo(
    () => [
      { value: "all" as const, label: t("deals.status.menu.all") },
      ...DEAL_STATUSES.map((value) => ({
        value,
        label: t(`deals.status.menu.${value}`),
        tone: STATUS_TONES[value],
      })),
    ],
    [t],
  );
  const sortOptions = useMemo(
    () =>
      DEAL_SORTS.map((value) => {
        const [SortIcon, color] = SORT_ICONS[value];
        return {
          value,
          label: t(`deals.sort.${value}`),
          icon: (
            <Icon boxSize="4" color={color} aria-hidden>
              <SortIcon />
            </Icon>
          ),
        };
      }),
    [t],
  );
  return (
    <Flex gap="2" align="center" wrap="wrap" data-cy="pipeline-toolbar">
      <Box flex="1 1 212px" maxW="380px">
        <FilterBar
          size="sm"
          searchValue={search}
          onSearchChange={onSearchChange}
          searchLabel={t("deals.search")}
          searchPlaceholder={t("deals.searchPlaceholder")}
        />
      </Box>
      <TagsFilterMenu
        tagIds={tagIds}
        onToggle={onToggleTag}
        onClear={onClearTags}
      />
      <FilterMenu<StatusFilter>
        label={t("deals.status.label")}
        icon={FiCircleDot}
        value={status}
        allValue="all"
        options={statusOptions}
        onChange={onStatusChange}
        dataCy="pipeline-status-filter"
      />
      <FilterMenu<AssigneeChoice>
        label={tc("assignee.label")}
        icon={FiUserRound}
        value={assignee}
        allValue="all"
        options={assigneeOptions}
        onChange={onAssigneeChange}
        onOpenChange={onAgentsOpen}
        dataCy="pipeline-assignee-filter"
      />
      <FilterMenu<DealSort>
        label={t("deals.sort.idle")}
        icon={FiArrowUpDown}
        value={sort}
        allValue="manual"
        options={sortOptions}
        onChange={onSortChange}
        dataCy="pipeline-sort"
      />
      <FieldFilterButton
        kind="deal"
        stages={stages}
        value={fields}
        onChange={onFieldsChange}
      />
      <Flex
        gap="2"
        align="center"
        ms="auto"
        maxW="full"
        wrap="wrap"
        justify="flex-end"
      >
        {counts ? <BoardSummary counts={counts} /> : null}
        {onEditStages && onOpenWebhooks ? (
          <PipelineSettingsMenu
            pipeline={pipeline}
            onEditStages={onEditStages}
            onOpenWebhooks={onOpenWebhooks}
          />
        ) : null}
      </Flex>
    </Flex>
  );
});

const SUMMARY_DOTS = {
  open: "status.info.fg",
  won: "status.success.fg",
  lost: "status.error.fg",
} as const;

/** "12 negócios · • 9 em aberto · • 1 ganho · • 2 perdidos", in a pill. */
function BoardSummary({ counts }: { counts: PipelineBoard }) {
  const { t } = useTranslation("pipeline");
  return (
    <Flex
      align="center"
      gap="2"
      wrap="wrap"
      minH="9"
      px="3"
      borderRadius="lg"
      borderWidth="1px"
      borderColor="border.subtle"
      bg="bg.surface"
      fontSize="sm"
      whiteSpace="nowrap"
      fontVariantNumeric="tabular-nums"
      data-cy="pipeline-summary"
    >
      <Text as="span" fontWeight="semibold" color="text.primary">
        {t("deals.total", { count: counts.total })}
      </Text>
      {(["open", "won", "lost"] as const).map((key) => (
        <Flex
          key={key}
          as="span"
          align="center"
          gap="1.5"
          color="text.secondary"
        >
          <Box
            as="span"
            aria-hidden
            boxSize="1.5"
            borderRadius="full"
            bg={SUMMARY_DOTS[key]}
          />
          {t(`deals.${key}`, { count: counts[key] })}
        </Flex>
      ))}
    </Flex>
  );
}
