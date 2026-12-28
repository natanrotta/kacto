import { Fragment, memo, useRef } from "react";
import { Box, Button, Flex, Icon, IconButton, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { FieldFilterDTO } from "@pingo/shared-types";
import { FiX } from "@/design-system/foundations/icons";
import { useCascade } from "@/design-system/motion";
import type { RecordKind } from "@/modules/custom-fields/domain/entities/CustomField";
import {
  useFilterFields,
  fieldKey,
  type StageOption,
} from "@/modules/custom-fields/hooks/useFilterFields";
import { operatorKey } from "@/modules/custom-fields/utils/fieldFilter";
import { displayValue } from "@/modules/custom-fields/utils/fieldValue";
import { FIELD_TYPE_ICONS } from "@/modules/custom-fields/utils/fieldTypes";

interface Props {
  kind: RecordKind;
  stages?: readonly StageOption[];
  value: FieldFilterDTO;
  onChange: (value?: FieldFilterDTO) => void;
}

export const ActiveFieldFilters = memo(function ActiveFieldFilters({
  kind,
  stages,
  value,
  onChange,
}: Props) {
  const { t } = useTranslation("customFields");
  const { byKey } = useFilterFields(kind, stages);
  const root = useRef<HTMLDivElement>(null);
  useCascade(
    root,
    value,
    (node) => node.querySelectorAll("[data-filter-chip]"),
    { y: 5, scale: 0.97 },
  );
  return (
    <Flex
      ref={root}
      role="group"
      aria-label={t("filter.active")}
      align="center"
      gap="2"
      wrap="wrap"
    >
      {value.conditions.map((condition, index) => {
        const { kind: source, operator, value: raw, to } = condition;
        const key = fieldKey(condition);
        const choice = byKey.get(key);
        const type = choice?.type ?? "TEXT";
        const label = choice
          ? `${t(`filter.${source}`)} · ${choice.label}`
          : t("filter.unavailable");
        const format = (input: string | number) => {
          if (!choice || type === "PHONE" || type === "RICH_TEXT")
            return String(input);
          if (type === "MULTI_OPTION" || type === "OPTION")
            return (
              choice.options.find((item) => item.id === input)?.label ?? "—"
            );
          return displayValue(choice, input);
        };
        const shown = to ? `${format(raw)} – ${format(to)}` : format(raw);
        const remaining = () => {
          const conditions = value.conditions.filter((_, i) => i !== index);
          onChange(conditions.length ? { ...value, conditions } : undefined);
        };
        return (
          <Fragment key={`${index}-${key}`}>
            {index > 0 && (
              <Text fontSize="2xs" fontWeight="semibold" color="text.muted">
                {t(value.match === "all" ? "filter.and" : "filter.or")}
              </Text>
            )}
            <Flex
              data-filter-chip=""
              align="center"
              gap="1.5"
              minW={0}
              maxW="full"
              h="8"
              pl="2.5"
              pr="1"
              borderRadius="lg"
              borderWidth="1px"
              borderColor="border.subtle"
              bg="bg.surface"
              boxShadow="shadow.control"
            >
              <Icon
                as={FIELD_TYPE_ICONS[type]}
                boxSize="3.5"
                aria-hidden
                color="text.brand"
              />
              <Box
                fontSize="xs"
                truncate
                maxW="min(360px, 64vw)"
                title={`${choice?.group} · ${label} ${t(operatorKey(type, operator))} ${shown}`}
              >
                <Text as="span" fontWeight="medium">
                  {label}
                </Text>{" "}
                <Text as="span" color="text.muted">
                  {t(operatorKey(type, operator)).toLocaleLowerCase()}
                </Text>{" "}
                <Text as="span" color="text.brand" fontWeight="semibold">
                  {shown}
                </Text>
              </Box>
              <IconButton
                size="2xs"
                variant="ghost"
                aria-label={t("filter.remove", { field: label })}
                onClick={remaining}
                color="text.muted"
                _hover={{ bg: "bg.hover", color: "text.primary" }}
              >
                <FiX />
              </IconButton>
            </Flex>
          </Fragment>
        );
      })}
      <Button
        size="xs"
        variant="ghost"
        color="text.secondary"
        data-cy="clear-field-filters"
        onClick={() => onChange(undefined)}
      >
        {t("filter.clear")}
      </Button>
    </Flex>
  );
});
