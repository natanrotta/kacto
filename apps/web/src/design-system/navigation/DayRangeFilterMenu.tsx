import { memo } from "react";
import { Button, Icon } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  MenuContent,
  MenuItem,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from "@/design-system/primitives/menu";
import { FiCalendar, FiChevronDown } from "@/design-system/foundations/icons";
import { DayRangeCalendar } from "@/design-system/navigation/DayRangeCalendar";
import { formatShortDate } from "@/shared/utils/date/date";
import { startOfDay } from "@/shared/utils/date/dayRange";

interface DayRangeFilterMenuProps {
  /** What it filters ("Criado em"): the button's text while no day is on. */
  label: string;
  /** `YYYY-MM-DD`, or null when that end is open. */
  from: string | null;
  to: string | null;
  onChange: (from: string, to: string) => void;
  onClear: () => void;
  dataCy?: string;
  portalled?: boolean;
  allowFuture?: boolean;
  /** A first click selects one day, a second extends the range. */
  singleDayOnStart?: boolean;
}

const dayText = (day: string) => formatShortDate(startOfDay(day).toISOString());

/** A filter by days: a range on a calendar. While one is on, the button says
 *  it. */
export const DayRangeFilterMenu = memo(function DayRangeFilterMenu({
  label: filterLabel,
  from,
  to,
  onChange,
  onClear,
  dataCy,
  portalled = true,
  allowFuture = false,
  singleDayOnStart = false,
}: DayRangeFilterMenuProps) {
  const { t } = useTranslation("common");
  const isActive = from !== null || to !== null;
  const label =
    from && to
      ? from === to
        ? dayText(from)
        : t("filter.range", {
            from: dayText(from < to ? from : to),
            to: dayText(from < to ? to : from),
          })
      : from
        ? singleDayOnStart
          ? dayText(from)
          : t("filter.since", { day: dayText(from) })
        : to
          ? t("filter.until", { day: dayText(to) })
          : filterLabel;

  return (
    <MenuRoot
      positioning={{
        placement: "bottom-end",
        ...(!portalled && { strategy: "fixed", hideWhenDetached: true }),
      }}
      closeOnSelect={false}
    >
      <MenuTrigger asChild>
        <Button
          variant="outline"
          data-cy={dataCy}
          data-active={isActive || undefined}
          aria-label={isActive ? `${filterLabel}: ${label}` : filterLabel}
          borderColor={isActive ? "border.brand" : undefined}
          bg={isActive ? "bg.brand.subtle" : undefined}
          color={isActive ? "text.brand" : undefined}
        >
          <Icon boxSize={3.5} color="text.muted" aria-hidden>
            <FiCalendar />
          </Icon>
          {label}
          <Icon boxSize={3.5} color="text.muted" aria-hidden>
            <FiChevronDown />
          </Icon>
        </Button>
      </MenuTrigger>
      <MenuContent
        w="min(280px, calc(100vw - 24px))"
        portalled={portalled}
        maxH="var(--available-height)"
        overflowY="auto"
      >
        <DayRangeCalendar
          allowFuture={allowFuture}
          from={from}
          to={to}
          onChange={onChange}
          ariaLabel={filterLabel}
          dataCy={dataCy ? `${dataCy}-calendar` : undefined}
        />
        <MenuSeparator />
        <MenuItem
          value="clear"
          onClick={onClear}
          disabled={!isActive}
          justifyContent="center"
          color="text.secondary"
        >
          {t("filter.clear")}
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  );
});
