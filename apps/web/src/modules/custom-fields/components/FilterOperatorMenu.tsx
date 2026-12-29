import { chakra, Flex, Icon, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FIELD_HEIGHT, fieldBase } from "@kacto/theme";
import {
  FIELD_OPERATORS_BY_TYPE,
  type FieldOperator,
  type CustomFieldType,
} from "@kacto/shared-types";
import {
  MenuContent,
  MenuRadioItem,
  MenuRadioItemGroup,
  MenuRoot,
  MenuTrigger,
} from "@/design-system/primitives/menu";
import { FiChevronDown, FiSearch, FiSearchX } from "@/design-system/foundations/icons";
import { operatorKey } from "@/modules/custom-fields/utils/fieldFilter";

const SYMBOLS = {
  contains: <FiSearch />,
  notContains: <FiSearchX />,
  eq: "=",
  neq: "≠",
  gt: ">",
  lt: "<",
  between: "↔",
};

interface Props {
  type: CustomFieldType;
  value: FieldOperator;
  disabled: boolean;
  onChange: (operator: FieldOperator) => void;
}

export function FilterOperatorMenu({ type, value, disabled, onChange }: Props) {
  const { t } = useTranslation("customFields");
  const operators = FIELD_OPERATORS_BY_TYPE[type];
  const label = (key: FieldOperator) => t(operatorKey(type, key));
  return (
    <Flex direction="column" gap="1.5" minW={0}>
      <Text textStyle="label" color="text.secondary">
        {t("filter.operator")}
      </Text>
      <MenuRoot
        lazyMount
        unmountOnExit
        positioning={{
          strategy: "fixed",
          placement: "bottom-start",
          gutter: 6,
          hideWhenDetached: true,
        }}
      >
        <MenuTrigger asChild>
          <chakra.button
            {...fieldBase}
            type="button"
            disabled={disabled}
            data-cy="filter-operator"
            aria-label={`${t("filter.operator")}, ${label(value)}`}
            display="flex"
            alignItems="center"
            gap="2"
            h={FIELD_HEIGHT}
            w="full"
            px="2.5"
            cursor="pointer"
            _hover={{ borderColor: "border.strong" }}
            _expanded={{
              borderColor: "border.focus",
              boxShadow: "input-focus",
              "& svg": { transform: "rotate(180deg)" },
            }}
          >
            <Text as="span" flex="1" textAlign="start" truncate>
              {label(value)}
            </Text>
            <Icon
              boxSize="4"
              color="text.muted"
              transition="transform 180ms ease"
              _motionReduce={{ transition: "none" }}
            >
              <FiChevronDown />
            </Icon>
          </chakra.button>
        </MenuTrigger>
        <MenuContent
          portalled={false}
          minW="max(204px, var(--reference-width))"
          p="1.5"
          borderRadius="xl"
        >
          <MenuRadioItemGroup
            value={value}
            onValueChange={({ value: next }) => {
              const selected = operators.find((key) => key === next);
              if (selected) onChange(selected);
            }}
          >
            {operators.map((key) => (
              <MenuRadioItem
                key={key}
                value={key}
                minH="10"
                gap="2.5"
                px="2.5"
                fontSize="sm"
                borderRadius="lg"
                bg={key === value ? "bg.brand.subtle" : undefined}
                color={key === value ? "text.brand" : "text.primary"}
                css={{
                  "& svg": { color: "currentColor" },
                  "& [data-part=item-indicator]": {
                    display: "inline-flex",
                    transform: "none",
                  },
                }}
                _highlighted={{
                  bg: key === value ? "bg.brand.subtle" : "bg.hover",
                }}
                alignItems="center"
                transition="background-color 140ms ease"
              >
                <Flex
                  as="span"
                  aria-hidden
                  boxSize="6"
                  align="center"
                  justify="center"
                  fontWeight="medium"
                  borderRadius="md"
                  bg={key === value ? "bg.surface" : "bg.hover"}
                  color={key === value ? "text.brand" : "text.secondary"}
                  fontSize="md"
                >
                  {SYMBOLS[key]}
                </Flex>
                <Text
                  as="span"
                  fontWeight={key === value ? "semibold" : "medium"}
                >
                  {label(key)}
                </Text>
              </MenuRadioItem>
            ))}
          </MenuRadioItemGroup>
        </MenuContent>
      </MenuRoot>
    </Flex>
  );
}
