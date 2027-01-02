import {
  clock,
  dateLabel,
  minutes,
  eventColor,
} from "@/shared/utils/date/calendar";
import { useRef, useState, useLayoutEffect, type DragEvent } from "react";
import {
  Box,
  Flex,
  IconButton,
  Grid,
  Skeleton,
  Stack,
  Text,
  chakra,
} from "@chakra-ui/react";
import { INFINITE_PAGE_SIZE, type CalendarEventDTO } from "@kacto/shared-types";
import { FiPlus, FiEdit2, FiTrash2 } from "@/design-system/foundations/icons";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { AppModal } from "@/design-system/overlays/AppModal";
import { tagTint, tagColorToken } from "@/modules/contacts";
import type { CalendarModel } from "../hooks/useCalendarController";
import { positionEvents, today } from "../utils/calendar";

type Props = { model: CalendarModel };
const hours = Array.from({ length: 24 }, (_, i) => i);
const height = 64;
const tick = (start: number) => (start * height) / 60 + "px";

function useDrag(model: CalendarModel) {
  const drag = useRef<CalendarEventDTO | null>(null);
  const [target, setTarget] = useState("");
  function landing(e: DragEvent<HTMLElement>, day: string, timed: boolean) {
    if (!timed) return day;
    const box = e.currentTarget.getBoundingClientRect();
    const offset = Math.max(
      0,
      Math.min(95, Math.floor(((e.clientY - box.top) * 96) / box.height)),
    );
    return day + "T" + clock(offset * 15);
  }
  return {
    target,
    source: (event: CalendarEventDTO) => ({
      draggable: event.editable,
      onDragStart: (e: DragEvent<HTMLElement>) => {
        if (!event.editable) {
          e.preventDefault();
          return;
        }
        drag.current = event;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", event.start);
      },
      onDragEnd: () => {
        drag.current = null;
        setTarget("");
      },
    }),
    destination: (day: string, timed = false) => ({
      onDragOver: (e: DragEvent<HTMLElement>) => {
        if (!drag.current) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setTarget(landing(e, day, timed));
      },
      onDrop: (e: DragEvent<HTMLElement>) => {
        const event = drag.current;
        if (!event) return;
        e.preventDefault();
        const at = landing(e, day, timed);
        drag.current = null;
        setTarget("");
        model.drop(event, day, timed ? at.slice(11) : event.start);
      },
    }),
  };
}
type Drag = ReturnType<typeof useDrag>;

function EventButton({
  event,
  model: m,
  drag,
  timed = false,
}: {
  event: CalendarEventDTO;
  model: CalendarModel;
  drag: Drag;
  timed?: boolean;
}) {
  const owner = event.userName ?? m.t("account");
  const end = clock(minutes(event.start) + event.duration);
  const label = [
    event.start + " – " + end,
    event.title,
    owner,
    m.t(event.status),
  ].join(" · ");
  const color = eventColor(event);
  const cancelled = event.status === "cancelled";
  return (
    <chakra.button
      type="button"
      {...drag.source(event)}
      onClick={() => {
        m.open?.({ event });
      }}
      aria-label={label}
      title={label}
      display="block"
      w="full"
      h={timed ? "full" : { base: "5", md: "6" }}
      minW="0"
      textAlign="start"
      overflow="hidden"
      borderRadius="md"
      px={{ base: "0.5", md: "1.5" }}
      py="0.5"
      fontSize="xs"
      lineHeight="short"
      cursor={event.editable ? "grab" : "pointer"}
      textDecoration={cancelled ? "line-through" : undefined}
      borderInlineStartWidth="3px"
      borderInlineStartColor={
        cancelled ? "border.default" : tagColorToken(color)
      }
      bg={cancelled ? "bg.muted" : tagTint(color)}
      color={cancelled ? "text.muted" : "text.primary"}
      _hover={{ boxShadow: "shadow.card" }}
      focusVisibleRing="inside"
    >
      <Text as="span" display="block" truncate fontWeight="medium">
        {event.start}
        <Box as="span" hideBelow={timed ? undefined : "sm"}>
          {" "}
          {event.title}
        </Box>
      </Text>
      {timed && event.duration >= 45 && (
        <Text as="span" display="block" truncate>
          {owner}
        </Text>
      )}
    </chakra.button>
  );
}

function Overflow({
  events,
  model: m,
  day,
}: Props & { events: CalendarEventDTO[]; day: string }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const more = m.t("more", { count: events.length - 3 });
  const title = dateLabel(day, m.language, { dateStyle: "full" });
  return (
    <>
      <chakra.button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-label={more}
        onClick={() => setOpen(true)}
        w="full"
        textAlign="start"
        fontSize="xs"
        px="1"
        color="text.brand"
        fontWeight="medium"
        focusVisibleRing="inside"
        _hover={{ textDecoration: "underline" }}
      >
        <Box as="span" hideBelow="md">
          {more}
        </Box>
        <Box as="span" hideFrom="md">
          +{events.length - 3}
        </Box>
      </chakra.button>
      <AppModal
        isOpen={open}
        onClose={() => setOpen(false)}
        finalFocusEl={() => trigger.current}
        size="sm"
        title={title}
        hideFooter
        isBodyFill
        scrollBehavior="inside"
      >
        <DayEvents
          model={m}
          events={events}
          title={title}
          onClose={() => setOpen(false)}
        />
      </AppModal>
    </>
  );
}

function DayEvents({
  model: m,
  events,
  title,
  onClose,
}: Props & {
  events: CalendarEventDTO[];
  title: string;
  onClose: () => void;
}) {
  // The grid has already loaded and filtered the day. Mount one batch at a time.
  const [limit, setLimit] = useState(INFINITE_PAGE_SIZE);
  return (
    <Stack
      role="region"
      aria-label={title}
      tabIndex={0}
      gap="1"
      minH="0"
      // Five three-line rows and four gaps. Longer titles can wrap inside the list.
      maxH="24.75rem"
      overflowY="auto"
      overscrollBehavior="contain"
      focusVisibleRing="inside"
    >
      {events.slice(0, limit).map((event) => (
        <Flex
          key={event.id}
          flexShrink={0}
          align="center"
          borderRadius="md"
          borderInlineStartWidth="3px"
          borderInlineStartColor={tagColorToken(eventColor(event))}
          _hover={{ bg: tagTint(eventColor(event)) }}
          _focusWithin={{ bg: tagTint(eventColor(event)) }}
          css={{
            "@media (hover:hover) and (pointer:fine)": {
              "&:not(:hover):not(:focus-within) [data-actions]": {
                opacity: 0,
              },
            },
          }}
        >
          <chakra.button
            minW="0"
            flex="1"
            aria-label={[
              event.start +
                " – " +
                clock(minutes(event.start) + event.duration),
              event.title,
              event.userName ?? m.t("account"),
              event.contactName,
              m.t(event.status),
            ]
              .filter(Boolean)
              .join(" · ")}
            type="button"
            textAlign="start"
            borderRadius="md"
            px="3"
            py="2"
            focusVisibleRing="inside"
            onClick={() => {
              onClose();
              m.open?.({ event });
            }}
          >
            <Text
              fontWeight="medium"
              fontSize="sm"
              overflowWrap="anywhere"
              textDecoration={
                event.status === "cancelled" ? "line-through" : undefined
              }
            >
              {event.title}
            </Text>
            <Text fontSize="sm">
              {event.start} – {clock(minutes(event.start) + event.duration)}
            </Text>
            <Text color="text.muted" fontSize="xs" overflowWrap="anywhere">
              {[
                event.userName ?? m.t("account"),
                event.contactName,
                m.t(event.status),
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </chakra.button>
          {event.editable && (
            <Flex data-actions="" pe="1" gap="0.5">
              <IconButton
                size="xs"
                variant="ghost"
                aria-label={m.t("editNamed", { title: event.title })}
                title={m.t("edit")}
                onClick={() => {
                  onClose();
                  m.open?.({ event });
                }}
              >
                <FiEdit2 aria-hidden />
              </IconButton>
              <IconButton
                size="xs"
                variant="ghost"
                color="status.error.fg"
                aria-label={m.t("deleteNamed", { title: event.title })}
                title={m.t("delete")}
                onClick={() => m.setDeleting(event)}
              >
                <FiTrash2 aria-hidden />
              </IconButton>
            </Flex>
          )}
        </Flex>
      ))}
      {limit < events.length && (
        <LoadMoreFooter
          key={limit}
          hideButton
          failed={false}
          isLoading={false}
          onLoadMore={() => setLimit(limit + INFINITE_PAGE_SIZE)}
        />
      )}
    </Stack>
  );
}

function AddIcon() {
  return (
    <Box
      as="span"
      data-add=""
      aria-hidden
      position="absolute"
      insetInlineEnd="1"
      top="1"
      display="grid"
      placeItems="center"
      boxSize="6"
      borderRadius="full"
      bg="bg.brand.subtle"
      color="text.brand"
      opacity="0"
      pointerEvents="none"
    >
      <FiPlus size={16} />
    </Box>
  );
}

const addAffordance = {
  "&:hover [data-add], &:focus-within [data-add]": { opacity: 1 },
};

function Month({ model: m, drag }: Props & { drag: Drag }) {
  return (
    <Grid
      templateColumns="repeat(7,minmax(0,1fr))"
      templateRows={"auto repeat(" + m.days.length / 7 + ", minmax(6rem,1fr))"}
      minH="full"
    >
      {m.days.slice(0, 7).map((day) => (
        <Text
          key={day}
          p="2"
          textAlign="center"
          fontSize="xs"
          color="text.muted"
          fontWeight="medium"
          textTransform="capitalize"
        >
          {dateLabel(day, m.language, { weekday: "short" })}
        </Text>
      ))}
      {m.days.map((day, i) => {
        const events = m.events.get(day) ?? [];
        const current = day === today();
        const inside = day.slice(0, 7) === m.day.slice(0, 7);
        const date = dateLabel(day, m.language, { dateStyle: "full" });
        return (
          <Box
            key={day}
            data-day={day}
            position="relative"
            borderInlineStartWidth={i % 7 ? "1px" : "0"}
            borderTopWidth="1px"
            borderColor="border.subtle"
            bg={
              drag.target === day
                ? "bg.brand.subtle"
                : inside
                  ? "bg.surface"
                  : "bg.subtle"
            }
            css={addAffordance}
            {...drag.destination(day)}
          >
            <chakra.button
              type="button"
              position="absolute"
              inset="0"
              w="full"
              h="full"
              focusVisibleRing="inside"
              aria-label={m.t("addAt", { date })}
              onClick={() => m.create(day)}
              _hover={{ bg: "bg.hover" }}
            >
              <AddIcon />
            </chakra.button>
            <Stack
              p={{ base: "0.5", md: "1" }}
              gap="0.5"
              position="relative"
              pointerEvents="none"
              css={{ "& > *": { pointerEvents: "auto" } }}
            >
              <chakra.button
                type="button"
                aria-label={date}
                aria-current={current ? "date" : undefined}
                onClick={() => {
                  m.navigate(day);
                  m.changeView("day");
                }}
                boxSize="6"
                borderRadius="full"
                fontSize="xs"
                fontWeight="medium"
                bg={current ? "bg.brand.solid" : undefined}
                color={
                  current
                    ? "text.onBrand"
                    : inside
                      ? "text.primary"
                      : "text.muted"
                }
                focusVisibleRing="inside"
              >
                {Number(day.slice(8))}
              </chakra.button>
              {m.phase === "skeleton" && i % 3 === 1 && (
                <Skeleton
                  h="6"
                  w="full"
                  borderRadius="md"
                  aria-hidden
                  pointerEvents="none"
                />
              )}
              {events.slice(0, 3).map((event) => (
                <EventButton
                  key={event.id}
                  event={event}
                  model={m}
                  drag={drag}
                />
              ))}
              {events.length > 3 && (
                <Overflow events={events} model={m} day={day} />
              )}
            </Stack>
          </Box>
        );
      })}
    </Grid>
  );
}

function TimeColumns({ model: m, drag }: Props & { drag: Drag }) {
  const columns = "3.75rem repeat(" + m.days.length + ",minmax(0,1fr))";
  return (
    <Box minW={m.view === "day" ? "0" : "48rem"}>
      <Grid
        templateColumns={columns}
        position="sticky"
        top="0"
        zIndex="docked"
        bg="bg.surface"
        borderBottomWidth="1px"
        borderColor="border.subtle"
      >
        <Box />
        {m.days.map((day) => (
          <chakra.button
            key={day}
            py="2"
            fontWeight="medium"
            fontSize="sm"
            color={day === today() ? "text.brand" : "text.primary"}
            textTransform="capitalize"
            focusVisibleRing="inside"
            onClick={() => {
              m.navigate(day);
              m.changeView("day");
            }}
          >
            {dateLabel(day, m.language, { weekday: "short", day: "numeric" })}
          </chakra.button>
        ))}
      </Grid>
      <Grid templateColumns={columns}>
        <Box>
          {hours.map((h) => (
            <Text
              key={h}
              textAlign="end"
              h={height + "px"}
              pe="2"
              pt="1"
              fontSize="xs"
              color="text.muted"
            >
              {clock(h * 60)}
            </Text>
          ))}
        </Box>
        {m.days.map((day, index) => {
          const date = dateLabel(day, m.language);
          const at = drag.target.startsWith(day) ? drag.target.slice(11) : "";
          return (
            <Box
              key={day}
              data-day={day}
              position="relative"
              borderInlineStartWidth="1px"
              borderColor="border.subtle"
              {...drag.destination(day, true)}
            >
              {hours.map((h) => (
                <chakra.button
                  key={h}
                  type="button"
                  data-hour={h}
                  position="relative"
                  css={addAffordance}
                  display="block"
                  w="full"
                  h={height + "px"}
                  borderBottomWidth="1px"
                  borderColor="border.subtle"
                  aria-label={m.t("addAt", {
                    date: date + " " + clock(h * 60),
                  })}
                  focusVisibleRing="inside"
                  _hover={{ bg: "bg.hover" }}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    const quarter = e.detail
                      ? Math.min(
                          3,
                          Math.max(
                            0,
                            Math.floor(((e.clientY - r.top) * 4) / r.height),
                          ),
                        )
                      : 0;
                    m.create(day, clock(h * 60 + quarter * 15));
                  }}
                >
                  <AddIcon />
                </chakra.button>
              ))}
              {m.phase === "skeleton" && (
                <Skeleton
                  position="absolute"
                  top={tick((9 + (index % 3)) * 60)}
                  h="12"
                  insetInline="1"
                  aria-hidden
                  pointerEvents="none"
                />
              )}
              {positionEvents(m.events.get(day) ?? []).map(
                ({ event, column, start, group }) => (
                  <Box
                    key={event.id}
                    position="absolute"
                    insetInlineStart={(column * 100) / group.width + "%"}
                    w={100 / group.width + "%"}
                    px="0.5"
                    pb="0.5"
                    top={tick(start)}
                    h={tick(
                      Math.min(1440 - start, Math.max(20, event.duration)),
                    )}
                  >
                    <EventButton event={event} model={m} drag={drag} timed />
                  </Box>
                ),
              )}
              {at && (
                <Text
                  position="absolute"
                  pointerEvents="none"
                  top={tick(minutes(at))}
                  insetInline="0"
                  color="text.onBrand"
                  bg="bg.brand.solid"
                  fontSize="xs"
                  px="1"
                >
                  {at}
                </Text>
              )}
            </Box>
          );
        })}
      </Grid>
    </Box>
  );
}

export function CalendarGrid({ model }: Props) {
  const scroll = useRef<HTMLDivElement>(null);
  const drag = useDrag(model);
  useLayoutEffect(() => {
    if (scroll.current)
      scroll.current.scrollTop = model.view === "month" ? 0 : 7 * height;
  }, [model.view]);
  return (
    <Box
      ref={scroll}
      aria-busy={model.phase !== "ready"}
      data-cy="calendar-grid"
      overflow="auto"
      flex="1"
      minH="15rem"
      borderTopWidth="1px"
      borderColor="border.subtle"
    >
      {model.view === "month" ? (
        <Month model={model} drag={drag} />
      ) : (
        <TimeColumns model={model} drag={drag} />
      )}
    </Box>
  );
}
