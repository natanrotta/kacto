import { dateLabel } from "@/shared/utils/date/calendar";
import {
  Button,
  Flex,
  IconButton,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { CALENDAR_STATUSES } from "@kacto/shared-types";
import { FilterModal } from "@/design-system/overlays/FilterModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { PageHeader } from "@/design-system/layout/PageHeader";
import { Panel } from "@/design-system/layout/Panel";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { FormField } from "@/design-system/forms/FormField";
import { DateFieldInput } from "@/design-system/forms/DateFieldInput";
import { SelectControl, SelectField } from "@/design-system/forms/SelectField";
import {
  FiCalendar,
  FiClock,
  FiChevronLeft,
  FiChevronRight,
  FiSliders,
} from "@/design-system/foundations/icons";
import {
  useCalendarController,
  type CalendarModel,
} from "../hooks/useCalendarController";
import { validDay, today, type View } from "../utils/calendar";
import { calendarFieldStyles } from "../components/calendarFieldStyles";
import { LoadError } from "../components/LoadError";
import { ContactField } from "../components/ContactField";
import { CalendarGrid } from "../components/CalendarGrid";

function Filters({ model: m }: { model: CalendarModel }) {
  const { t, draft } = m;
  if (!draft) return null;
  return (
    <FilterModal
      isOpen
      title={t("filters")}
      description={t("filterHint")}
      onClose={m.closeFilters}
      onClear={m.clearFilters}
      onPrimaryAction={m.applyFilters}
      isPrimaryDisabled={!validDay(draft.date)}
      submitOnEnter
    >
      <SimpleGrid
        css={calendarFieldStyles}
        columns={{ base: 1, sm: 2 }}
        gap="4"
      >
        <DateFieldInput
          label={t("date")}
          value={draft.date}
          onChange={(v) => m.editFilters({ date: v ?? "" })}
        />
        <SelectControl
          label={t("calendars")}
          multiple
          selected={draft.users}
          onChange={m.choose}
          searchable={m.others.length > 8}
          options={[
            { value: m.self, label: t("mine") },
            { value: "account", label: t("account") },
            ...(m.admin
              ? [
                  { value: "team", label: t("all") },
                  ...m.others.map((p) => ({ value: p.id, label: p.name })),
                ]
              : []),
          ]}
        />
        {m.contacts && (
          <ContactField
            id={draft.contactId}
            value={m.contact.data}
            onChange={(contactId) => m.editFilters({ contactId })}
          />
        )}
        <SelectField
          label={t("status")}
          value={draft.status}
          onChange={(status) => m.editFilters({ status })}
          options={[
            { value: "", label: t("any") },
            ...CALENDAR_STATUSES.map((value) => ({ value, label: t(value) })),
          ]}
        />
        <FormField
          label={t("search")}
          placeholder={t("titlePlaceholder")}
          value={draft.search}
          onChange={(search) => m.editFilters({ search })}
          maxLength={160}
        />
        {m.members.isError && <LoadError retry={m.members.refetch} />}
      </SimpleGrid>
    </FilterModal>
  );
}
export function CalendarPage() {
  const m = useCalendarController();
  const { t, language, day, view, from, to, query } = m;
  const heading =
    view === "month"
      ? dateLabel(day, language, { month: "long", year: "numeric" })
      : view === "week"
        ? dateLabel(from, language, { month: "short", day: "numeric" }) +
          " – " +
          dateLabel(to, language)
        : dateLabel(day, language, { dateStyle: "long" });
  const filtered = !!(
    m.status ||
    m.search ||
    m.contactId ||
    !m.users.includes(m.self) ||
    m.users.length !== (m.admin ? 1 : 2) ||
    (!m.admin && !m.users.includes("account"))
  );
  return (
    <>
      <PageHeader
        title={t("title")}
        icon={FiCalendar}
        primaryAction={{ label: t("create"), onClick: () => m.create() }}
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => m.create(undefined, undefined, true)}
          >
            <FiClock />
            {t("slots")}
          </Button>
        }
      />
      <Panel
        flex="1"
        minH="0"
        maxH={{ base: "calc(100dvh - 13rem)", md: "calc(100dvh - 7rem)" }}
        overflow="auto"
      >
        <Flex wrap="wrap" align="center" gap="2" p="3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => m.navigate(today())}
          >
            {t("today")}
          </Button>
          <Flex align="center">
            <IconButton
              size="sm"
              variant="ghost"
              aria-label={t("previous")}
              onClick={() => m.shiftBy(-1)}
            >
              <FiChevronLeft />
            </IconButton>
            <IconButton
              size="sm"
              variant="ghost"
              aria-label={t("next")}
              onClick={() => m.shiftBy(1)}
            >
              <FiChevronRight />
            </IconButton>
          </Flex>
          <Text
            flex="1"
            fontSize={{ base: "sm", md: "md" }}
            minW="32"
            fontWeight="semibold"
            css={{ "&::first-letter": { textTransform: "uppercase" } }}
            aria-live="polite"
          >
            {heading}
          </Text>
          <SegmentedControl<View>
            value={view}
            onChange={m.changeView}
            ariaLabel={t("view")}
            options={(["month", "week", "day"] as const).map((value) => ({
              value,
              label: t(value),
            }))}
          />
          <Button
            size="sm"
            variant={m.draft || filtered ? "subtle" : "ghost"}
            colorPalette={filtered ? "brand" : "gray"}
            aria-haspopup="dialog"
            aria-expanded={!!m.draft}
            onClick={m.openFilters}
          >
            <FiSliders />
            {t("filters")}
          </Button>
        </Flex>
        <Filters model={m} />
        {query.isError && m.phase === "ready" && (
          <LoadError retry={query.refetch} />
        )}
        {(!query.isError || query.data || m.phase !== "ready") && (
          <CalendarGrid model={m} />
        )}
      </Panel>
      {m.deleting && (
        <ConfirmDialog
          isOpen
          title={t("deleteTitle")}
          description={
            <Stack gap="2" overflowWrap="anywhere">
              <Text fontWeight="medium">
                {t("deleteEvent", {
                  title: m.deleting.title,
                  date: dateLabel(m.deleting.day, m.language),
                  time: m.deleting.start,
                })}
              </Text>
              <Text>{t("deleteHint")}</Text>
            </Stack>
          }
          confirmLabel={t("delete")}
          onConfirm={m.confirmDelete}
          isLoading={m.isDeleting}
          isLocked={m.isDeleting}
          onClose={() => m.setDeleting(null)}
        />
      )}
    </>
  );
}
