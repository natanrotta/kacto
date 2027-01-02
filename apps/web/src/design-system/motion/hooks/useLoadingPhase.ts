import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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
  requestKey?: string,
): LoadingPhase {
  return usePhase(loading, region, false, requestKey);
}

// Only Suspense fallbacks hand their clock to the next component. A later
// tab, overlay or independent request must start its own wait.
export function useFallbackPhase(region: string) {
  const phase = usePhase(true, region, true);
  return phase === "skeleton" ? "skeleton" : "pending";
}

// In the page shell a cold read reserves its own region immediately. Keep
// the grace period for a code-only fallback: the destination may be cached.
function startTiming(immediate: boolean): Timing {
  const started = performance.now();
  return immediate ? { started, shown: started } : { started };
}

function usePhase(
  loading: boolean,
  region: string | undefined,
  fallback: boolean,
  requestKey?: string,
): LoadingPhase {
  const scope = useContext(LoadingScope);
  const immediate = !!scope && !fallback;
  const previousKey = useRef(requestKey);
  const [timing, setTiming] = useState<Timing | undefined>(() => {
    const inherited = region ? scope?.regions.get(region) : undefined;
    if (inherited?.shown !== undefined || fallback) {
      return inherited ?? startTiming(false);
    }
    return loading ? startTiming(immediate) : undefined;
  });

  useLayoutEffect(() => {
    if (!fallback || !region || !scope || !timing) return;
    scope.regions.set(region, timing);
    return () => {
      if (scope.regions.get(region) === timing) scope.regions.delete(region);
    };
  }, [scope, region, timing, fallback]);

  useLayoutEffect(() => {
    if (!motionRuntime.enabled) return;
    // Switching to another result (including a warm one) cancels only the
    // previous placeholder, without remounting the toolbar or losing focus.
    if (previousKey.current !== requestKey) {
      previousKey.current = requestKey;
      setTiming(loading ? startTiming(immediate) : undefined);
      return;
    }
    if (!timing) {
      if (loading) setTiming(startTiming(immediate));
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
  }, [loading, timing, immediate, requestKey]);

  if (!motionRuntime.enabled) return loading ? "skeleton" : "ready";
  if (timing?.shown !== undefined) return "skeleton";
  return loading ? "pending" : "ready";
}
