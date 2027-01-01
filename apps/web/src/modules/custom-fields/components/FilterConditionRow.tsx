import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { memo, useRef, useState } from "react";
import { Box, Flex, Grid, Icon, IconButton, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  MAX_FILTER_TEXT_LENGTH,
  type FieldConditionDTO,
} from "@kacto/shared-types";
import { useEnterOnMount, useEnterOnChange } from "@/design-system/motion";
import {
  FiTrash2,
  FiAtSign,
  FiUserRound,
  FiLayers,
  FiBriefcase,
  FiCircleDot,
} from "@/design-system/foundations/icons";
import { FormField } from "@/design-system/forms/FormField";
import { FilterOperatorMenu } from "./FilterOperatorMenu";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { SearchSelect } from "@/design-system/forms/SearchSelect";
import {
  fieldKey,
  type FilterChoice,
} from "@/modules/custom-fields/hooks/useFilterFields";
import { normalize } from "@/modules/custom-fields/utils/templateSearch";
import {
  emptyCondition,
  type conditionProblem,
} from "@/modules/custom-fields/utils/fieldFilter";
import { FIELD_TYPE_ICONS } from "@/modules/custom-fields/utils/fieldTypes";
import { CustomFieldInput } from "./CustomFieldInput";
import { DateFieldInput } from "@/design-system/forms/DateFieldInput";

const PAGE_SIZE = INFINITE_PAGE_SIZE;

function FieldIcon({ item }: { item: FilterChoice }) {
  const icon =
    item.field === "name"
      ? FiUserRound
      : item.field === "email"
        ? FiAtSign
        : item.field === "stageId"
          ? FiLayers
          : item.field === "status"
            ? FiCircleDot
            : FIELD_TYPE_ICONS[item.type];
  return (
    <Flex
      as="span"
      boxSize="5"
      aria-hidden
      align="center"
      justify="center"
      borderRadius="md"
      color="text.brand"
      bg="bg.brand.subtle"
    >
      <Icon as={icon} boxSize="3.5" />
    </Flex>
  );
}

function FieldPicker({
  choices,
  choice,
  onSelect,
}: {
  choices: FilterChoice[];
  choice?: FilterChoice;
  onSelect: (choice: FilterChoice) => void;
}) {
  const { t } = useTranslation("customFields");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [source, setSource] = useState(choice?.kind ?? choices[0]!.kind);
  const term = normalize(search);
  const items = choices.filter(
    (item) => item.kind === source && (!term || item.search.includes(term)),
  );
  const caption = choice ? t(`filter.${choice.kind}`) : t("filter.field");
  return (
    <SearchSelect
      label={
        choice && typeof choice.field !== "string"
          ? `${caption} · ${choice.group}`
          : caption
      }
      onOpenChange={(open) => {
        if (open) setSource(choice?.kind ?? choices[0]!.kind);
      }}
      listHeader={
        choices.some((item) => item.kind !== source) ? (
          <Box p="2" pb="0">
            <SegmentedControl<FieldConditionDTO["kind"]>
              isFitted
              ariaLabel={t("filter.origin")}
              value={source}
              options={[
                {
                  value: "contact",
                  label: t("filter.contact"),
                  icon: <FiUserRound />,
                },
                {
                  value: "deal",
                  label: t("filter.deal"),
                  icon: <FiBriefcase />,
                },
              ]}
              onChange={(kind) => {
                setSource(kind);
                setLimit(PAGE_SIZE);
                setSearch("");
              }}
            />
          </Box>
        ) : undefined
      }
      groupBy={(item) => item.group}
      placeholder={t("filter.pick")}
      searchPlaceholder={t("filter.search")}
      emptyText={t("filter.noFields")}
      value={
        choice ? (
          <>
            <FieldIcon item={choice} />
            <Text flex="1" truncate title={choice.group}>
              {choice.label}
            </Text>
          </>
        ) : null
      }
      search={search}
      onSearchChange={(value) => {
        setSearch(value);
        setLimit(PAGE_SIZE);
      }}
      items={items.slice(0, limit)}
      hasMore={items.length > limit}
      onLoadMore={() => setLimit((size) => size + PAGE_SIZE)}
      getKey={fieldKey}
      isSelected={(item) => item === choice}
      onSelect={onSelect}
      renderItem={(item) => (
        <>
          <FieldIcon item={item} />
          <Text fontSize="sm" fontWeight="medium" overflowWrap="anywhere">
            {item.label}
          </Text>
        </>
      )}
      data-cy="filter-field"
    />
  );
}

interface RowProps {
  id: number;
  choices: FilterChoice[];
  choice?: FilterChoice;
  condition: FieldConditionDTO | null;
  problem: ReturnType<typeof conditionProblem>;
  onChange: (id: number, next: FieldConditionDTO) => void;
  onRemove?: (id: number) => void;
}

export const FilterConditionRow = memo(function FilterConditionRow({
  id,
  choices,
  choice,
  condition,
  problem,
  onChange,
  onRemove,
}: RowProps) {
  const { t } = useTranslation("customFields");
  const { operator, value, to } = condition ?? {};
  const row = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLDivElement>(null);
  useEnterOnMount(row, { y: 9, scale: 0.988 });
  useEnterOnChange(input, condition ? fieldKey(condition) + operator : "", {
    y: 4,
  });
  const between = operator === "between";
  const type = choice?.type ?? "TEXT";
  const setValue = (next: string | number | null) =>
    condition && onChange(id, { ...condition, value: next ?? "" });
  const label = between ? t("filter.from") : t("filter.value");
  const error = problem === "invalid" ? t("errors.invalid") : undefined;
  return (
    <Flex
      ref={row}
      gap="3"
      align="start"
      p="4"
      borderWidth="1px"
      borderColor="border.default"
      borderRadius="xl"
      bg="bg.surface"
      boxShadow="shadow.control"
      transition="box-shadow 180ms ease"
      _focusWithin={{ boxShadow: "shadow.card" }}
      data-cy="filter-condition"
    >
      <Grid
        flex="1"
        minW={0}
        gap="3"
        templateColumns={{
          base: "minmax(0, 1fr)",
          md: condition
            ? "minmax(0, 1fr) 150px minmax(0, 1.25fr)"
            : "minmax(0, 1fr)",
        }}
      >
        <Box minW={0}>
          <FieldPicker
            choices={choices}
            choice={choice}
            onSelect={(item) => {
              if (item !== choice) onChange(id, emptyCondition(item));
            }}
          />
          {problem === "unavailable" && (
            <Text fontSize="xs" color="status.error.fg">
              {t("filter.unavailable")}
            </Text>
          )}
        </Box>
        {condition && (
          <>
            <FilterOperatorMenu
              type={type}
              value={condition.operator}
              disabled={!choice}
              onChange={(selected) =>
                onChange(id, {
                  kind: condition.kind,
                  field: condition.field,
                  value: condition.value,
                  operator: selected,
                })
              }
            />
            <Grid
              ref={input}
              css={{ "& .chakra-field__label": { textStyle: "label" } }}
              key={fieldKey(condition)}
              minW={0}
              gap="2"
              templateColumns={
                between
                  ? { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" }
                  : "minmax(0, 1fr)"
              }
            >
              {type === "TEXT" || type === "RICH_TEXT" || type === "PHONE" ? (
                <FormField
                  label={label}
                  value={String(value)}
                  onChange={setValue}
                  placeholder={t("fields.textPlaceholder")}
                  maxLength={MAX_FILTER_TEXT_LENGTH}
                  inputMode={type === "PHONE" ? "tel" : "text"}
                  error={error}
                  autoComplete="off"
                  disabled={!choice}
                />
              ) : (
                <CustomFieldInput
                  label={label}
                  error={error}
                  field={{
                    type: type === "MULTI_OPTION" ? "OPTION" : type,
                    options: choice?.options ?? [],
                  }}
                  value={condition.value === "" ? null : condition.value}
                  onChange={(next) => {
                    if (!Array.isArray(next)) setValue(next);
                  }}
                />
              )}
              {between && (
                <DateFieldInput
                  label={t("filter.to")}
                  value={to ?? ""}
                  onChange={(next) =>
                    onChange(id, { ...condition, to: next ?? "" })
                  }
                  error={
                    problem === "reversed"
                      ? t("filter.reversed")
                      : problem === "invalidEnd"
                        ? t("errors.invalid")
                        : undefined
                  }
                />
              )}
            </Grid>
          </>
        )}
      </Grid>
      {onRemove && (
        <IconButton
          variant="ghost"
          size="sm"
          color="text.muted"
          _hover={{ color: "status.error.fg", bg: "status.error.bg" }}
          mt="calc(1.25rem + {spacing.1.5})"
          aria-label={t("filter.remove", {
            field: choice?.label ?? t("filter.field"),
          })}
          onClick={() => onRemove(id)}
        >
          <FiTrash2 />
        </IconButton>
      )}
    </Flex>
  );
});
