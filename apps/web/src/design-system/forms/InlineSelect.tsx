import { memo, type ReactNode } from "react";
import { chakra, Icon } from "@chakra-ui/react";
import {
  MenuContent,
  MenuRadioItem,
  MenuRadioItemGroup,
  MenuRoot,
  MenuTrigger,
} from "@/design-system/primitives/menu";
import { StatusDot, type StatusTone } from "@/design-system/data/StatusBadge";
import { FiChevronDown } from "@/design-system/foundations/icons";

export interface InlineSelectOption<T extends string> {
  value: T;
  label: string;
  /** Before the label. */
  icon?: ReactNode;
  /** Status marker in the menu. Omit for the unfiltered option. */
  tone?: StatusTone;
}

interface InlineSelectProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: InlineSelectOption<T>[];
  ariaLabel: string;
  dataCy?: string;
  /** FilterMenu supplies the outlined trigger when the menu sits outside a field. */
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  portalled?: boolean;
}

/** A borderless picker for filter bars, or a custom trigger in FilterMenu. */
function InlineSelectComponent<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  dataCy,
  onOpenChange,
  trigger,
  portalled,
}: InlineSelectProps<T>) {
  const selected = options.find((option) => option.value === value);

  return (
    <MenuRoot
      onOpenChange={({ open }) => onOpenChange?.(open)}
      positioning={trigger ? { placement: "bottom-end" } : undefined}
    >
      <MenuTrigger asChild>
        {trigger ?? (
          <chakra.button
            type="button"
            data-cy={dataCy}
            aria-label={
              selected ? `${ariaLabel}: ${selected.label}` : ariaLabel
            }
            display="flex"
            alignItems="center"
            gap={1.5}
            h="100%"
            maxW="140px"
            px={3}
            color="text.secondary"
            fontSize="xs"
            cursor="pointer"
            transition="color 150ms ease"
            _hover={{ color: "text.primary" }}
            _focusVisible={{
              outline: "2px solid",
              outlineColor: "border.focus",
              outlineOffset: "-2px",
            }}
          >
            {selected?.icon}
            <chakra.span truncate>{selected?.label}</chakra.span>
            <Icon boxSize={3} color="text.muted" flexShrink={0}>
              <FiChevronDown />
            </Icon>
          </chakra.button>
        )}
      </MenuTrigger>
      <MenuContent
        _motionReduce={{ animationName: "none" }}
        portalled={portalled}
        {...(trigger
          ? { minW: "220px", p: "1.5", borderRadius: "xl" }
          : { maxH: "320px", maxW: "280px" })}
      >
        <MenuRadioItemGroup
          value={value}
          // Only offered values reach here.
          onValueChange={(details) => onChange(details.value as T)}
        >
          {options.map((option) => (
            <MenuRadioItem
              key={option.value}
              value={option.value}
              {...(trigger && {
                minH: "9",
                px: "2.5",
                gap: "2.5",
                borderRadius: "lg",
                fontSize: "sm",
              })}
            >
              {option.tone ? (
                <StatusDot tone={option.tone} />
              ) : trigger && option.icon ? (
                <chakra.span display="inline-flex" flexShrink={0} aria-hidden>
                  {option.icon}
                </chakra.span>
              ) : (
                option.icon
              )}
              <chakra.span truncate>{option.label}</chakra.span>
            </MenuRadioItem>
          ))}
        </MenuRadioItemGroup>
      </MenuContent>
    </MenuRoot>
  );
}

export const InlineSelect = memo(
  InlineSelectComponent,
) as typeof InlineSelectComponent;
