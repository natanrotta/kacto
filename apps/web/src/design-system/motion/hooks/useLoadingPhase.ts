import { createContext, useContext, useLayoutEffect, useState } from "react";
import { MOTION, motionRuntime } from "../presets/tokens";

interface Timing {
  started: number;
  shown?: number;
}

export type LoadingPhase = "pending" | "skeleton" | "ready";

// A new page gets a fresh clock. Only the matching fallback and region share
// timing, never rows, query keys or other session data.
export const LoadingScope = createContext<{
  regions: Map<string, Timing>;
  entered: number;
} | null>(null);

export function useLoadingPhase(
  loading: boolean,
  region?: string,
): LoadingPhase {
  return usePhase(loading, region, false);
}

// Only Suspense fallbacks hand their clock to the next component. A later
// tab, overlay or independent request must start its own wait.
export function useFallbackPhase(region: string) {
  const phase = usePhase(true, region, true);
  return phase === "skeleton" ? "skeleton" : "pending";
}

function usePhase(
  loading: boolean,
  region: string | undefined,
  fallback: boolean,
): LoadingPhase {
  const scope = useContext(LoadingScope);
  const [timing, setTiming] = useState<Timing | undefined>(
    () =>
      (region ? scope?.regions.get(region) : undefined) ??
      (loading ? { started: performance.now() } : undefined),
  );

  useLayoutEffect(() => {
    if (!fallback || !region || !scope || !timing) return;
    scope.regions.set(region, timing);
    return () => {
      if (scope.regions.get(region) === timing) scope.regions.delete(region);
    };
  }, [scope, region, timing, fallback]);

  useLayoutEffect(() => {
    if (!motionRuntime.enabled) return;
    if (!timing) {
      if (loading) setTiming({ started: performance.now() });
      return;
    }
    const { started, shown } = timing;
    if (loading && shown !== undefined) return;

    const finish = () => {
      setTiming(undefined);
    };
    if (!loading && shown === undefined) {
      finish();
      return;
    }
    const deadline =
      shown === undefined
        ? started + MOTION.pendingDelay
        : shown + MOTION.skeletonHold;
    const advance = loading
      ? () => setTiming({ started, shown: performance.now() })
      : finish;
    const remaining = deadline - performance.now();
    if (remaining <= 0) {
      advance();
      return;
    }
    const timer = window.setTimeout(advance, Math.ceil(remaining));
    return () => window.clearTimeout(timer);
  }, [loading, timing]);

  if (!motionRuntime.enabled) return loading ? "skeleton" : "ready";
  if (timing?.shown !== undefined) return "skeleton";
  return loading ? "pending" : "ready";
}
