import type { PropsWithChildren } from "react";
import { Box } from "@chakra-ui/react";
import { MOTION } from "@/design-system/motion";

/** Reserve space from the first frame. Never make ready data wait on a timer. */
export function DelayedSkeleton({ children }: PropsWithChildren) {
  return (
    <Box
      aria-busy="true"
      _motionSafe={{
        animationName: "kacto-fade-in",
        animationDuration: "fast",
        animationDelay: MOTION.pendingDelay + "ms",
        animationFillMode: "backwards",
      }}
    >
      {children}
    </Box>
  );
}
