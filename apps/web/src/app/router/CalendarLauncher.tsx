import { useState, Suspense, type PropsWithChildren } from "react";
import { useFeature } from "@/core/access/FeatureContext";
import { CalendarContext, type CalendarSeed } from "@/shared/context/calendar";
import { CalendarEditor } from "@/modules/calendar/routes";

export function CalendarLauncher({ children }: PropsWithChildren) {
  const [seed, open] = useState<CalendarSeed | null>(null);
  const enabled = useFeature("CALENDAR");
  return (
    <CalendarContext.Provider value={enabled ? open : null}>
      {children}
      {enabled && seed && (
        <Suspense fallback={null}>
          <CalendarEditor seed={seed} onClose={() => open(null)} />
        </Suspense>
      )}
    </CalendarContext.Provider>
  );
}
