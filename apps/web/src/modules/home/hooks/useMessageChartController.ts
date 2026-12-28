import { useState } from "react";

import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { HomeOverviewDTO } from "@pingo/shared-types";

import { useArrowKeyFocus } from "@/shared/hooks/useArrowKeyFocus";

export type Messages = NonNullable<HomeOverviewDTO["messages"]>;

// Keep every day in the totals, but avoid hundreds of one-pixel bars.
function messageSeries(days: string[], messages: Messages) {
  const unit =
    days.length > 112 ? "monthly" : days.length > 31 ? "weekly" : "daily";
  const bars: (Messages[number] & { start: string; end: string })[] = [];
  days.forEach((date, i) => {
    const last = bars[bars.length - 1];
    const next =
      unit === "monthly"
        ? date.endsWith("-01")
        : unit === "daily" || i % 7 === 0;
    if (!last || next) {
      bars.push({ start: date, end: date, ...messages[i] });
    } else {
      last.end = date;
      last.received += messages[i].received;
      last.sent += messages[i].sent;
    }
  });
  return { unit, bars };
}

function axisStep(max: number) {
  const scale = 10 ** Math.floor(Math.log10(max / 4));
  return Math.max(1, Math.ceil(max / 4 / scale) * scale);
}
export function useMessageChartController({
  days: dates,
  messages: daily,
}: {
  days: string[];
  messages: Messages;
}) {
  const { t, i18n } = useTranslation("home");
  const { unit, bars: messages } = messageSeries(dates, daily);
  const days = messages.map((bar) => bar.start);
  const navigate = useNavigate();
  const [selected, select] = useState<number | null>(null);
  const focusDay = useArrowKeyFocus("horizontal", '[role="img"]');
  const axis = new Intl.NumberFormat(i18n.language, {
    notation: "compact",
    maximumFractionDigits: 1,
  });
  const number = new Intl.NumberFormat(i18n.language);
  const date = new Intl.DateTimeFormat(i18n.language, {
    day: unit === "monthly" ? undefined : "2-digit",
    month: "short",
    timeZone: "UTC",
  });
  const labels = days.map((day) => date.format(new Date(day)));
  const shortDate = new Intl.DateTimeFormat(i18n.language, {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });
  const intervals = messages.map(({ start, end }, i) =>
    start === end && unit === "daily"
      ? labels[i]
      : `${shortDate.format(new Date(start))} – ${shortDate.format(new Date(end))}`,
  );
  const received = messages.reduce((sum, d) => sum + d.received, 0);
  const sent = messages.reduce((sum, d) => sum + d.sent, 0);
  const step = axisStep(
    Math.max(1, ...messages.map((d) => d.sent + d.received)),
  );
  const total = received + sent;
  const day = selected === null ? undefined : messages[selected];
  const sparse = days.length > 7;
  const labelStep = Math.ceil(days.length / 6);
  return {
    t,
    unit,
    messages,
    days,
    navigate,
    selected,
    select,
    focusDay,
    axis,
    number,
    labels,
    shortDate,
    intervals,
    received,
    sent,
    step,
    total,
    day,
    sparse,
    labelStep,
  };
}
