import { useEffect, useState } from "react";
import { usePageReturn } from "@/shared/hooks/usePageReturn";

export const periods = [
  { id: "morning", start: 6 },
  { id: "noon", start: 11 },
  { id: "afternoon", start: 13 },
  { id: "dusk", start: 17 },
  { id: "night", start: 19 },
] as const;

export type Period = (typeof periods)[number]["id"];
export type LandscapeMode = Period | "auto";

export function localPeriod(date: Date): Period {
  const hour = date.getHours();
  let current: Period = "night";
  for (const { start, id } of periods) {
    if (hour < start) break;
    current = id;
  }
  return current;
}

export function useAuthLandscape() {
  const [mode, setMode] = useState<LandscapeMode>("auto");
  const [now, setNow] = useState(() => new Date());
  usePageReturn(() => setNow(new Date()));

  useEffect(() => {
    const timer = window.setTimeout(
      () => setNow(new Date()),
      60_000 - (Date.now() % 60_000),
    );
    return () => window.clearTimeout(timer);
  }, [now]);

  const period = mode === "auto" ? localPeriod(now) : mode;
  return { mode, setMode, period, now };
}
