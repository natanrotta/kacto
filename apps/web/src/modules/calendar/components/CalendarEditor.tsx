import { dateLabel, minutes, clock } from "@/shared/utils/date/calendar";
import { useState, useEffect, useRef } from "react";
import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";
import { MOTION, useEnterOnChange } from "@/design-system/motion";
import {
  Box,
  Button,
  Flex,
  Icon,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FIELD_HEIGHT } from "@kacto/theme";
import { CALENDAR_STATUSES, type CalendarStatus } from "@kacto/shared-types";
import { AppModal } from "@/design-system/overlays/AppModal";
import { FiClock } from "@/design-system/foundations/icons";
import { DateFieldInput } from "@/design-system/forms/DateFieldInput";
import { HourFieldInput } from "@/design-system/forms/HourFieldInput";
import { FormField } from "@/design-system/forms/FormField";
import { SwitchRow } from "@/design-system/forms/SwitchRow";
import { SelectField } from "@/design-system/forms/SelectField";
import type { CalendarSeed } from "@/shared/context/calendar";
import { useOpeningHours } from "../hooks/useHoursController";
import { validDay, validDuration } from "../utils/calendar";
import { useCalendarOptions } from "../hooks/useCalendarOptions";
import { useEventEditor } from "../hooks/useEventEditor";
import { EventColor } from "./EventColor";
import { calendarFieldStyles } from "./calendarFieldStyles";
import { Duration } from "./Duration";
import { ContactField } from "./ContactField";
import { LoadError } from "./LoadError";

interface Props {
  seed: CalendarSeed;
  onClose: () => void;
}
export function CalendarEditor({ seed, onClose }: Props) {
  const { t, i18n } = useTranslation("calendar");
  const { event } = seed;
  if (event && !event.editable)
    return (
      <AppModal
        isOpen
        title={t("details")}
        onClose={onClose}
        hideFooter
        size="sm"
      >
        <Stack gap="2" overflowWrap="anywhere">
          <Text fontWeight="semibold">{event.title}</Text>
          <Text>
            {dateLabel(event.day, i18n.language)} · {event.start} –{" "}
            {clock(minutes(event.start) + event.duration)}
          </Text>
          <Text color="text.muted">
            {event.userName ?? t("account")} · {t(event.status)}
          </Text>
          {event.contactName && <Text>{event.contactName}</Text>}
        </Stack>
      </AppModal>
    );
  return <Editor seed={seed} onClose={onClose} />;
}

type Model = ReturnType<typeof useEventEditor>;
function SlotList({ model: m }: { model: Model }) {
  const { t, availability: q, data, setField, setSlots, language } = m;
  if (!validDay(data.day) || !validDuration(data.duration))
    return <Text role="alert">{t("invalid")}</Text>;
  if (q.isError) return <LoadError retry={q.refetch} />;
  if (!q.data)
    return (
      <Flex h="32" align="center" justify="center">
        <LoadingIndicator size="sm" muted />
      </Flex>
    );
  const { nextDay, nextSlots } = q.data;
  const slots = nextDay ? nextSlots : q.data.slots;
  return (
    <Stack gap="3">
      {!q.data.slots.length && (
        <Text fontSize="sm" color="text.muted">
          {t("noSlots")}
        </Text>
      )}
      {nextDay && (
        <Text fontSize="sm" fontWeight="semibold">
          {t("nextSlot", {
            date: dateLabel(nextDay, language, { dateStyle: "full" }),
          })}
        </Text>
      )}
      {(["morning", "afternoon", "evening"] as const).map((group) => {
        const items = slots.filter(
          (time) =>
            (time < "12:00"
              ? "morning"
              : time < "18:00"
                ? "afternoon"
                : "evening") === group,
        );
        return items.length ? (
          <Box key={group}>
            <Text fontSize="sm" fontWeight="medium" mb="1.5">
              {t(group)}
            </Text>
            <Flex wrap="wrap" gap="1.5">
              {items.map((time) => (
                <Button
                  key={time}
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (nextDay) setField("day", nextDay);
                    setField("start", time);
                    setSlots(false);
                  }}
                >
                  {time}
                </Button>
              ))}
            </Flex>
          </Box>
        ) : null;
      })}
    </Stack>
  );
}

function Editor({ seed, onClose }: Props) {
  const settings = useOpeningHours();
  const options = useCalendarOptions();
  const ready =
    settings.data &&
    (!options.admin || (options.members.data && !options.members.hasNextPage));
  const m = useEventEditor(
    seed,
    onClose,
    ready ? settings.data : undefined,
    options,
  );
  const { event } = seed;
  const { t, data, choices, slots, setSlots, setField, contact, save } = m;
  const { day, start, userId, contactId, status } = data;
  const [shown, setShown] = useState<typeof m.view | null>(null);
  const view = m.view;
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(view), 180);
    return () => window.clearTimeout(timer);
  }, [view]);
  const loading =
    shown !== view || (!ready && !settings.isError && !options.members.isError);
  const content = useRef<HTMLDivElement>(null);
  useEnterOnChange(content, loading, { y: 0, durationMs: MOTION.fast });
  const showInvite = contactId && status === "scheduled";
  return (
    <AppModal
      isOpen
      onClose={onClose}
      title={t(slots ? "slots" : event ? "edit" : "create")}
      description={t("zone")}
      size="md"
      height={{
        base: "min(40rem, calc(100dvh - 4rem))",
        md: "min(37rem, calc(100dvh - 4rem))",
      }}
      isLocked={save.isPending}
      isPrimaryLoading={save.isPending}
      isPrimaryDisabled={
        loading || !m.valid || !!m.occupied || (!m.isDirty && !!event)
      }
      primaryActionLabel={slots ? undefined : t("save")}
      onPrimaryAction={slots ? undefined : m.submit}
      isBodyFill
      cancelActionLabel={view === "choose" ? t("back") : undefined}
      onCancelAction={view === "choose" ? () => setSlots(false) : undefined}
    >
      {loading ? (
        <Flex flex="1" align="center" justify="center" aria-busy="true">
          <LoadingIndicator size="sm" muted />
        </Flex>
      ) : !ready ? (
        <LoadError
          retry={settings.isError ? settings.refetch : options.members.refetch}
        />
      ) : (
        <Stack
          ref={content}
          css={calendarFieldStyles}
          flexShrink={0}
          gap={{ base: "3", md: "4" }}
          minW="0"
        >
          {!slots && (
            <Flex align="end" gap="2">
              <FormField
                flex="1"
                required
                label={t("name")}
                placeholder={t("titlePlaceholder")}
                value={data.title}
                maxLength={160}
                error={m.errors.title}
                onChange={(v) => setField("title", v)}
              />
              <EventColor
                value={data.color}
                onChange={(color) => setField("color", color)}
              />
            </Flex>
          )}
          <SimpleGrid minChildWidth="8.75rem" gap="3">
            <SelectField
              label={t("owner")}
              options={choices}
              searchable={choices.length > 8}
              value={userId ?? "account"}
              onChange={(v) => m.changeOwner(v === "account" ? null : v)}
            />
            {!slots && (
              <SelectField
                label={t("status")}
                value={status}
                options={CALENDAR_STATUSES.map((value) => ({
                  value,
                  label: t(value),
                }))}
                onChange={(v) => {
                  setField("status", v as CalendarStatus);
                  setField("invite", false);
                }}
              />
            )}
            {slots && (
              <DateFieldInput
                label={t("date")}
                value={day}
                onChange={(v) => setField("day", v ?? "")}
              />
            )}
          </SimpleGrid>
          {!slots && (
            <SimpleGrid columns={2} gap="3">
              <DateFieldInput
                label={t("date")}
                required
                value={day}
                onChange={(v) => setField("day", v ?? "")}
              />
              <HourFieldInput
                label={t("time")}
                required
                value={start}
                onChange={(v) => setField("start", v ?? "")}
              />
            </SimpleGrid>
          )}
          <Duration
            value={data.duration}
            key={userId ?? "account"}
            onChange={m.changeDuration}
            action={
              !slots &&
              userId && (
                <Button
                  ms="auto"
                  px={{ base: "0.5", sm: "3" }}
                  h={FIELD_HEIGHT}
                  size="sm"
                  colorPalette="brand"
                  variant="ghost"
                  onClick={() => setSlots(true)}
                >
                  <Icon hideBelow="sm" as={FiClock} aria-hidden />
                  {t("slots")}
                </Button>
              )
            }
          />
          {slots ? (
            <SlotList model={m} />
          ) : (
            <>
              {!m.valid || m.occupied ? (
                <Text role="alert" color="status.error.fg" fontSize="sm">
                  {t(m.occupied ? "busy" : "invalid")}
                </Text>
              ) : null}
              {options.contacts && (
                <ContactField
                  id={contactId}
                  value={contact.data}
                  onChange={(id) => {
                    setField("contactId", id);
                    setField("invite", false);
                  }}
                />
              )}
              {contact.isError && <LoadError retry={contact.refetch} />}
              {m.warning && (
                <Text role="status" fontSize="sm">
                  {t("warning")}
                </Text>
              )}
              {m.invalidatesInvitation && (
                <Text fontSize="sm" color="text.muted">
                  {t("invalidates")}
                </Text>
              )}
              {showInvite && (
                <SwitchRow
                  isFlush
                  label={t(event?.invited ? "resend" : "invite")}
                  isDisabled={!m.canInvite}
                  hint={
                    !contact.isLoading && !contact.data?.email
                      ? t("missingEmail")
                      : undefined
                  }
                  checked={data.invite && m.canInvite}
                  onChange={(v) => setField("invite", v)}
                />
              )}
            </>
          )}
        </Stack>
      )}
    </AppModal>
  );
}
