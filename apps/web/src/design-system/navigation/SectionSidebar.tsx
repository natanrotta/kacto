import { memo, useId, useLayoutEffect, useRef } from "react";
import { Box, chakra, Flex, Icon, Tabs, Text } from "@chakra-ui/react";
import { PAGE_GUTTER_TOP } from "@/shared/constants/layout";
import type { IconType } from "@/design-system/foundations/icons";
import { SectionSidebarGroups } from "./SectionSidebarGroups";

export interface SectionSidebarItem<T extends string> {
  value: T;
  /** A line icon or a URL for a module with its own illustrated mark. */
  icon: IconType | string;
  label: string;
  /** What is in it, in a few words ("Nome, avatar e senha"). */
  hint: string;
}

interface SectionGrouping<T extends string> {
  collapseLabel: string;
  groups: readonly {
    id: string;
    label: string;
    icon: IconType;
    values: readonly T[];
  }[];
}

type SectionSidebarProps<T extends string> = {
  items: SectionSidebarItem<T>[];
  value: T;
  label: string;
  heading?: string;
  dataCy: string;
} & (
  | {
      tabs?: false;
      grouping?: SectionGrouping<T>;
      onChange: (value: T) => void;
    }
  | { tabs: true; grouping?: never; onChange?: never }
);

/** The section menu of a page, or the tab list of a bounded workspace.
 * Tabs delegate selection and keyboard navigation to their enclosing Tabs.Root. */
function SectionSidebarComponent<T extends string>({
  items,
  value,
  label,
  heading = label,
  dataCy,
  tabs,
  grouping,
  onChange,
}: SectionSidebarProps<T>) {
  const prefix = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  const grouped = !!grouping;
  const current = grouping?.groups.find((group) =>
    group.values.includes(value),
  )?.id;
  useLayoutEffect(() => {
    const button = active.current;
    const list = button?.closest("ul");
    if (!button || !list) return;
    const panel = panelRef.current;
    const reveal = () => {
      if (button.closest("[inert]")) return;
      const horizontal = getComputedStyle(list).flexDirection === "row";
      const scroller = horizontal ? list : panel;
      if (!scroller) return;
      const item = button.getBoundingClientRect();
      const view = scroller.getBoundingClientRect();
      if (horizontal) {
        if (item.left < view.left || item.right > view.right)
          scroller.scrollLeft +=
            item.left - view.left - (view.width - item.width) / 2;
      } else if (item.top < view.top || item.bottom > view.bottom) {
        scroller.scrollTop +=
          item.top - view.top - (view.height - item.height) / 2;
      }
    };
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    // Group expansion changes the panel height on every frame. Re-centering
    // on those frames would pull the list away from the clicked heading.
    if (panel && !grouped) observer.observe(panel);
    return () => observer.disconnect();
  }, [value, grouped]);

  const list = (entries: SectionSidebarItem<T>[]) => (
    <Flex
      as="ul"
      listStyleType="none"
      direction={{ base: "row", lg: "column" }}
      gap="1"
      overflowX={{ base: "auto", lg: "visible" }}
    >
      {entries.map((item) => {
        const isCurrent = item.value === value;
        const illustrated = typeof item.icon === "string";
        const button = (
          <chakra.button
            ref={isCurrent ? active : undefined}
            id={grouped ? `${prefix}-item-${item.value}` : undefined}
            type="button"
            aria-current={!tabs && isCurrent ? "page" : undefined}
            onClick={onChange ? () => onChange(item.value) : undefined}
            data-cy={`${dataCy}-nav-${item.value}`}
            display="flex"
            alignItems="center"
            gap="3"
            w={{ base: "auto", lg: "full" }}
            px="3"
            py="2.5"
            borderRadius="lg"
            textAlign="start"
            bg={isCurrent ? "bg.brand.subtle" : "transparent"}
            transition="background-color 150ms ease"
            _hover={{ bg: isCurrent ? "bg.brand.subtle" : "bg.hover" }}
            _focusVisible={{
              outline: "2px solid",
              outlineColor: "border.focus",
              outlineOffset: "-2px",
            }}
          >
            <Flex
              as="span"
              boxSize="8"
              flexShrink={0}
              align="center"
              justify="center"
              borderRadius="md"
              borderWidth={isCurrent || illustrated ? 0 : "1px"}
              borderColor="border.subtle"
              bg={
                illustrated
                  ? "transparent"
                  : isCurrent
                    ? "bg.brand.solid"
                    : "bg.surface"
              }
              color={isCurrent ? "text.onBrand" : "text.secondary"}
              boxShadow={isCurrent && !illustrated ? "xs" : undefined}
              transition="background-color 150ms ease, color 150ms ease"
              aria-hidden
            >
              {typeof item.icon === "string" ? (
                <img src={item.icon} alt="" width={20} height={20} />
              ) : (
                <Icon boxSize="4">
                  <item.icon />
                </Icon>
              )}
            </Flex>
            <Flex as="span" direction="column" minW={0} lineHeight="1.3">
              <Text
                as="span"
                fontSize="sm"
                fontWeight="medium"
                color="text.primary"
                truncate
              >
                {item.label}
              </Text>
              <Text
                as="span"
                display={{ base: "none", lg: "block" }}
                fontSize="xs"
                color="text.muted"
                truncate
              >
                {item.hint}
              </Text>
            </Flex>
          </chakra.button>
        );
        return (
          <li key={item.value} role={tabs ? "presentation" : undefined}>
            {tabs ? (
              <Tabs.Trigger value={item.value} asChild>
                {button}
              </Tabs.Trigger>
            ) : (
              button
            )}
          </li>
        );
      })}
    </Flex>
  );

  return (
    <Box
      data-cy={`${dataCy}-sidebar`}
      flexShrink={0}
      w={{ base: "full", lg: "240px" }}
      minH={0}
      px="2"
      py={tabs ? { base: "2", lg: 0 } : PAGE_GUTTER_TOP}
      bg="bg.shell"
      borderRightWidth={{ lg: "1px" }}
      borderBottomWidth={{ base: "1px", lg: 0 }}
      borderColor="border.subtle"
    >
      <Box
        ref={panelRef}
        position={{ lg: tabs ? "relative" : "sticky" }}
        top={
          tabs ? undefined : { lg: "calc(var(--page-header-h, 0px) + 16px)" }
        }
        maxH={{
          lg: tabs ? "full" : "calc(100dvh - var(--page-header-h, 0px) - 56px)",
        }}
        overflowY={{ lg: "auto" }}
        css={
          grouped
            ? {
                overflowAnchor: "none",
                scrollPaddingBlockStart: "10",
                "&, & *": { scrollbarWidth: "none" },
                "&::-webkit-scrollbar, & *::-webkit-scrollbar": {
                  display: "none",
                },
              }
            : undefined
        }
        scrollbarWidth={grouped ? "none" : "thin"}
      >
        <chakra.nav aria-label={label} data-cy={`${dataCy}-nav`}>
          {grouping ? (
            <SectionSidebarGroups
              heading={heading}
              dataCy={dataCy}
              collapseLabel={grouping.collapseLabel}
              current={current}
              value={value}
              groups={grouping.groups.flatMap(({ id, label, icon, values }) => {
                const entries = items.filter((item) =>
                  values.includes(item.value),
                );
                return entries.length
                  ? [{ id, label, icon, content: list(entries) }]
                  : [];
              })}
            />
          ) : (
            <>
              <Text
                display={{ base: "none", lg: "block" }}
                fontSize="xs"
                color="text.muted"
                px="3"
                mb="2"
              >
                {heading}
              </Text>
              {tabs ? (
                <Tabs.List asChild aria-label={label}>
                  {list(items)}
                </Tabs.List>
              ) : (
                list(items)
              )}
            </>
          )}
        </chakra.nav>
      </Box>
    </Box>
  );
}

export const SectionSidebar = memo(
  SectionSidebarComponent,
) as typeof SectionSidebarComponent;
