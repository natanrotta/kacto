import type { PropsWithChildren } from "react";
import { Box } from "@chakra-ui/react";
import { MOTION, type LoadingPhase } from "@/design-system/motion";

export interface SkeletonProps {
  /** The owning region keeps the placeholder mounted until its phase ends. */
  phase?: Exclude<LoadingPhase, "ready">;
}

/** Reserve the final layout. A stand-alone Suspense fallback has no owning
 * query, so it uses the same delay in CSS and never blocks its children. */
export function DelayedSkeleton({
  children,
  phase,
}: PropsWithChildren<SkeletonProps>) {
  return (
    <Box
      aria-busy="true"
      minW="0"
      opacity={phase === "pending" ? 0 : undefined}
      _motionSafe={
        phase
          ? undefined
          : {
              animationName: "kacto-fade-in",
              animationDuration: "fast",
              animationDelay: MOTION.pendingDelay + "ms",
              animationFillMode: "backwards",
            }
      }
    >
      {children}
    </Box>
  );
}
