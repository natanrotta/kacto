import {
  Fragment,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Box,
  Button,
  chakra,
  Flex,
  Icon,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import {
  FiChevronDown,
  FiMinimize2,
  type IconType,
} from "@/design-system/foundations/icons";
import { EASE, MOTION } from "@/design-system/motion";

interface Group {
  id: string;
  label: string;
  icon: IconType;
  content: ReactNode;
}

interface Props {
  heading: string;
  dataCy: string;
  collapseLabel: string;
  current?: string;
  value: string;
  groups: Group[];
}

const timing = `${MOTION.base}ms ${EASE.standard}`;

/** Each disclosure owns its space. Keep its list mounted so a second click
 * reverses the current transition without scaling text or duplicating links. */
export function SectionSidebarGroups({
  heading,
  dataCy,
  collapseLabel,
  current,
  value,
  groups,
}: Props) {
  const prefix = useId();
  const wide = useBreakpointValue({ base: false, lg: true }, { ssr: false });
  const [open, setOpen] = useState<string[]>(() => (current ? [current] : []));
  const focused = useRef<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const latest = useRef<HTMLDivElement>(null);
  const lastOpened = open[open.length - 1];

  // A deep link can reveal a new destination without closing the other groups.
  useLayoutEffect(() => {
    if (current)
      setOpen((ids) => (ids.includes(current) ? ids : [...ids, current]));
  }, [current, value]);

  useLayoutEffect(() => {
    const button = trigger.current;
    const row = button?.parentElement;
    if (wide || !button || !row) return;
    const item = button.getBoundingClientRect();
    const view = row.getBoundingClientRect();
    if (item.left < view.left || item.right > view.right)
      row.scrollLeft += item.left - view.left - (view.width - item.width) / 2;
  }, [wide, current]);

  // Keep the newly opened row in the bounded mobile menu, even with motion off.
  useLayoutEffect(() => {
    const container = rows.current;
    const row = latest.current;
    if (!container || !row) return;
    const reveal = () => {
      const bottom = row.offsetTop + row.offsetHeight;
      if (row.offsetTop < container.scrollTop)
        container.scrollTop = row.offsetTop;
      else if (bottom > container.scrollTop + container.clientHeight)
        container.scrollTop = bottom - container.clientHeight;
    };
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(row);
    return () => observer.disconnect();
  }, [wide, lastOpened]);

  // On a breakpoint change the controls move between the two rows and
  // the column. Restore keyboard focus only when the old node lost it.
  useLayoutEffect(() => {
    if (focused.current && document.activeElement === document.body)
      document.getElementById(focused.current)?.focus();
  }, [wide]);

  const collapse = (
    <Button
      size={{ base: "sm", lg: "xs" }}
      variant="ghost"
      color="text.muted"
      id={`${prefix}-collapse`}
      aria-label={collapseLabel}
      title={collapseLabel}
      data-cy={`${dataCy}-collapse-all`}
      aria-disabled={!groups.some(({ id }) => open.includes(id))}
      onClick={() => setOpen([])}
      flexShrink={0}
      _active={{ transform: "none" }}
      _focusVisible={{ outlineOffset: "-2px" }}
    >
      <Icon aria-hidden>
        <FiMinimize2 />
      </Icon>
      <chakra.span hideBelow="lg">{collapseLabel}</chakra.span>
    </Button>
  );

  const panel = ({ id, content }: Group) => {
    const expanded = open.includes(id);
    return (
      <Box
        key={id}
        id={`${prefix}-${id}`}
        role="group"
        aria-labelledby={`${prefix}-button-${id}`}
        inert={!expanded}
        aria-hidden={!expanded}
        display="grid"
        gridTemplateRows={expanded ? "1fr" : "0fr"}
        transition={`grid-template-rows ${timing}`}
        _motionReduce={{ transition: "none" }}
        ref={id === lastOpened ? latest : undefined}
      >
        <Box minH={0} minW={0} overflow="hidden">
          {content}
        </Box>
      </Box>
    );
  };

  return (
    <Box
      onFocusCapture={(event) => {
        focused.current = event.target.id;
      }}
      onBlurCapture={() => {
        focused.current = null;
      }}
    >
      {wide && (
        <Flex
          align="center"
          justify="space-between"
          ps="3"
          pb="2"
          position="sticky"
          top={0}
          bg="bg.shell"
          zIndex="docked"
        >
          <Text fontSize="xs" color="text.muted">
            {heading}
          </Text>
          {collapse}
        </Flex>
      )}
      <Flex
        align={{ base: "center", lg: "stretch" }}
        direction={{ base: "row", lg: "column" }}
      >
        <Flex
          direction={{ base: "row", lg: "column" }}
          overflowX={{ base: "auto", lg: "visible" }}
          minW={0}
          flex="1"
        >
          {groups.map((group) => {
            const { id, label } = group;
            const expanded = open.includes(id);
            return (
              <Fragment key={id}>
                <Button
                  ref={current === id ? trigger : undefined}
                  id={`${prefix}-button-${id}`}
                  variant="ghost"
                  size="sm"
                  w={{ base: "auto", lg: "full" }}
                  justifyContent="flex-start"
                  flexShrink={0}
                  px={{ base: "1.5", lg: "2" }}
                  pe={{ base: "1.5", lg: "3" }}
                  gap={{ base: "1", lg: "2" }}
                  my="1"
                  _expanded={{
                    bg: "transparent",
                    color: "text.primary",
                    _hover: { bg: "bg.hover" },
                  }}
                  _active={{ transform: "none" }}
                  _focusVisible={{ outlineOffset: "-2px" }}
                  color={
                    current === id && !expanded ? "text.link" : "text.secondary"
                  }
                  fontWeight="semibold"
                  aria-expanded={expanded}
                  aria-controls={`${prefix}-${id}`}
                  data-cy={`${dataCy}-group-${id}`}
                  onClick={() =>
                    setOpen((ids) =>
                      ids.includes(id)
                        ? ids.filter((key) => key !== id)
                        : [...ids, id],
                    )
                  }
                >
                  <Flex
                    as="span"
                    aria-hidden
                    align="center"
                    justify="center"
                    boxSize="6"
                    flexShrink={0}
                    borderRadius="md"
                    bg={expanded ? "bg.brand.subtle" : "transparent"}
                    color={
                      expanded || current === id ? "text.link" : "text.muted"
                    }
                    transition={`background-color ${timing}, color ${timing}`}
                  >
                    <Icon boxSize="4">
                      <group.icon />
                    </Icon>
                  </Flex>
                  <chakra.span truncate>{label}</chakra.span>
                  <Box
                    aria-hidden
                    hideBelow="lg"
                    flex="1"
                    borderTopWidth="1px"
                    borderColor="border.subtle"
                    opacity={expanded ? 1 : 0}
                    transition={`opacity ${timing}`}
                  />
                  <Icon
                    aria-hidden
                    ms="auto"
                    color={expanded ? "text.link" : "currentColor"}
                    flexShrink={0}
                    transform={expanded ? "rotate(180deg)" : "rotate(0deg)"}
                    transition={`transform ${timing}, color ${timing}`}
                    _motionReduce={{ transition: "none" }}
                  >
                    <FiChevronDown />
                  </Icon>
                </Button>
                {wide && panel(group)}
              </Fragment>
            );
          })}
        </Flex>
        {!wide && collapse}
      </Flex>
      {!wide && (
        <Box
          ref={rows}
          position="relative"
          maxH="min(32dvh, 10rem)"
          overflowY="auto"
        >
          {groups.map(panel)}
        </Box>
      )}
    </Box>
  );
}
