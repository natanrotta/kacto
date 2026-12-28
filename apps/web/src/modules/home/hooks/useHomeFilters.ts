import { useSearchParams } from "react-router-dom";
import { HOME_WAIT_DAYS, type HomeFilters } from "@pingo/shared-types";
import { parseDay } from "@/shared/utils/date/dayRange";

// Keep the current slice when returning from a deal, request or campaign.
export function useHomeFilters() {
  const [params, setParams] = useSearchParams();
  const preset = params.get("days");
  const range = preset === "1" || preset === "30" ? preset : "7";
  const filters: HomeFilters = {};
  const from = parseDay(params.get("from"));
  const to = parseDay(params.get("to"));
  if (from && to) Object.assign(filters, { from, to });
  for (const key of ["pipelineId", "stageId", "assignee", "agentId"] as const) {
    const value = params.get(key);
    if (value) filters[key] = value;
  }
  const wait = HOME_WAIT_DAYS.find((n) => n === params.get("minDays"));
  if (wait) filters.minDays = wait;

  function apply(next: HomeFilters, days = range) {
    const search = new URLSearchParams();
    if (days !== "7") search.set("days", days);
    for (const [key, value] of Object.entries(next)) {
      if (value) search.set(key, value);
    }
    setParams(search, { replace: true });
  }

  return {
    range,
    filters,
    apply,
    setRange: (days: string) =>
      apply({ ...filters, from: undefined, to: undefined }, days),
    reset: () => apply({}, "7"),
  };
}
