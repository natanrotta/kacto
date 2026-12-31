import { useOptionSearch } from "@/design-system/forms/useOptionSearch";
import { OptionSearch } from "@/design-system/forms/OptionSearch";
import { memo, useId, useMemo, type ReactNode } from "react";
import { createListCollection, Flex, Icon, Select } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { fieldBase } from "@kacto/theme";
import { Field } from "@/design-system/primitives/field";
import { FiCheck, FiChevronDown, FiX } from "@/design-system/foundations/icons";

export interface SelectOption {
  label: string;
  value: string;
}

interface SelectFieldProps {
  label?: ReactNode;
  options: SelectOption[];
  searchable?: boolean;
  controlSize?: Select.RootProps["size"];
  value: string;
  error?: string;
  onChange: (value: string) => void;
  isDisabled?: boolean;
  required?: boolean;
  placeholder?: string;
  "aria-label"?: string;
  "data-cy"?: string;
}

function SelectFieldComponent({
  value,
  options,
  onChange,
  ...field
}: SelectFieldProps) {
  // An empty filter ("All") is a selectable item, distinct from a placeholder.
  const emptyId = useId();
  const items = useMemo(
    () =>
      options.map((item) => (item.value ? item : { ...item, value: emptyId })),
    [options, emptyId],
  );
  const key = value || emptyId;
  return (
    <SelectControl
      {...field}
      options={items}
      selected={items.some((item) => item.value === key) ? [key] : []}
      onChange={([next]) => onChange(next === emptyId ? "" : next)}
    />
  );
}

export const SelectField = memo(SelectFieldComponent);

interface SelectControlProps extends Omit<
  SelectFieldProps,
  "value" | "onChange"
> {
  selected: string[];
  onChange: (values: string[]) => void;
  multiple?: boolean;
  clearable?: boolean;
  emptyText?: string;
}

export function SelectControl({
  options,
  selected,
  onChange,
  searchable = false,
  multiple = false,
  clearable,
  emptyText,
  label,
  required,
  isDisabled,
  error,
  controlSize = "sm",
  placeholder,
  "aria-label": ariaLabel,
  "data-cy": dataCy,
}: SelectControlProps) {
  const { t } = useTranslation("common");
  const search = useOptionSearch();
  const canClear = clearable && selected.length > 0;
  // Keyboard navigation must follow the same options as the visible list.
  const visible =
    searchable && search.term
      ? options.filter((item) => search.matches(item.label))
      : options;
  const collection = useMemo(
    () => createListCollection({ items: visible }),
    [visible],
  );
  return (
    <Field
      label={label}
      required={required}
      disabled={isDisabled}
      invalid={!!error}
      errorText={error}
    >
      <Select.Root
        collection={collection}
        onOpenChange={({ open }) => {
          if (!open) search.reset();
        }}
        multiple={multiple}
        value={selected}
        onValueChange={({ value }) => onChange(value)}
        closeOnSelect={!multiple}
        size={controlSize}
        colorPalette="brand"
        positioning={{
          placement: "bottom-start",
          strategy: "fixed",
          sameWidth: true,
          gutter: 6,
          hideWhenDetached: true,
        }}
        lazyMount
        unmountOnExit
        translations={{ clearTriggerLabel: t("actions.clear") }}
      >
        <Select.HiddenSelect />
        <Select.Control>
          <Select.Trigger
            {...fieldBase}
            aria-label={ariaLabel}
            data-cy={dataCy}
            focusVisibleRing="none"
            pe={canClear ? "14" : "8"}
            px="2.5"
            _expanded={{
              borderColor: "border.focus",
              boxShadow: "input-focus",
            }}
          >
            <Select.ValueText
              truncate
              color={selected.length ? "text.primary" : "text.muted"}
              placeholder={placeholder}
            >
              {searchable && search.term
                ? options.find((item) => item.value === selected[0])?.label
                : undefined}
            </Select.ValueText>
          </Select.Trigger>
          <Select.IndicatorGroup gap="2" color="text.muted">
            {canClear ? (
              <Select.ClearTrigger>
                <FiX />
              </Select.ClearTrigger>
            ) : null}
            <Select.Indicator>
              <FiChevronDown />
            </Select.Indicator>
          </Select.IndicatorGroup>
        </Select.Control>
        <Select.Positioner>
          <Select.Content
            _motionReduce={{ animationName: "none" }}
            w="var(--reference-width)"
            maxH="min(264px, var(--available-height))"
            p="1.5"
          >
            {searchable && (
              <OptionSearch search={search} empty={visible.length === 0} />
            )}
            {!collection.items.length && emptyText ? (
              <Flex px="2" py="1.5" fontSize="sm" color="text.muted">
                {emptyText}
              </Flex>
            ) : null}
            {visible.map((item) => {
              const checked = selected.includes(item.value);
              return (
                <Select.Item
                  key={item.value}
                  item={item}
                  gap="2.5"
                  py="1.5"
                  cursor="pointer"
                >
                  {multiple ? (
                    <Flex
                      aria-hidden
                      boxSize="4"
                      align="center"
                      justify="center"
                      flexShrink={0}
                      borderWidth="1px"
                      borderRadius="sm"
                      borderColor={checked ? "border.brand" : "border.default"}
                      bg={checked ? "bg.brand.solid" : "bg.surface"}
                      transition="background-color 150ms ease, border-color 150ms ease"
                    >
                      {checked ? (
                        <Icon boxSize="3.5" color="text.onBrand">
                          <FiCheck />
                        </Icon>
                      ) : null}
                    </Flex>
                  ) : null}
                  <Select.ItemText flex="1" overflowWrap="anywhere">
                    {item.label}
                  </Select.ItemText>
                  {!multiple ? (
                    <Select.ItemIndicator>
                      <FiCheck />
                    </Select.ItemIndicator>
                  ) : null}
                </Select.Item>
              );
            })}
          </Select.Content>
        </Select.Positioner>
      </Select.Root>
    </Field>
  );
}
