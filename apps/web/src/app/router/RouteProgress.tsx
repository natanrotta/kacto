import { Box } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { MOTION } from "@/design-system/motion";

/** Feedback for a slow page import. The bar fades away independently of
 * the page, so arriving data never waits for an exit animation. */
export function RouteProgress({ pending }: { pending: boolean }) {
  const { t } = useTranslation("common");
  return (
    <Box
      role={pending ? "progressbar" : undefined}
      aria-label={pending ? t("searchSelect.loading") : undefined}
      aria-hidden={!pending}
      position="fixed"
      insetInline={0}
      top={0}
      h="3px"
      zIndex="overlay"
      pointerEvents="none"
      overflow="hidden"
      bg="bg.brand.subtle"
      opacity={pending ? 1 : 0}
      _motionSafe={{
        transitionProperty: "opacity",
        transitionDuration: "fast",
        transitionDelay: pending ? MOTION.pendingDelay + "ms" : "0ms",
      }}
    >
      <Box
        h="full"
        bg="brand.solid"
        _motionSafe={{
          w: pending ? "36%" : "full",
          animation: pending
            ? "kacto-progress 1.2s ease-in-out infinite"
            : undefined,
        }}
      />
    </Box>
  );
}
