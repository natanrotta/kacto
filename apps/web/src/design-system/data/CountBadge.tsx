import { memo, useRef } from "react";
import { MOTION, useEnterOnChange } from "@/design-system/motion";
import { chakra } from "@chakra-ui/react";

interface CountBadgeProps {
  count: number;
  /** Above it, the badge reads `max+` (99+). */
  max?: number;
  /** `solid` (`.badge`): blue, for what waits for the user (unread). `subtle`:
   *  the gray count beside a tab or a title. */
  variant?: "solid" | "subtle" | "navigation";
  /** The accessible text, when the number alone says too little ("3 não lidas"). */
  ariaLabel?: string;
}

const VARIANTS = {
  navigation: {
    position: "absolute",
    top: "2px",
    right: "2px",
    minW: "16px",
    h: "16px",
    px: "4px",
    bg: "bg.nav-dot",
    color: "bg.backdrop",
    fontWeight: "600",
    boxShadow: "shadow.navDot",
  },
  solid: { bg: "bg.brand.solid", color: "text.onBrand", fontWeight: "600" },
  subtle: { bg: "bg.hover", color: "text.muted", fontWeight: "500" },
} as const;

/** The counter: a number in a small rounded chip. Nothing is drawn at zero. */
export const CountBadge = memo(function CountBadge({
  count,
  max = 99,
  variant = "solid",
  ariaLabel,
}: CountBadgeProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const text = count > max ? `${max}+` : String(count);
  useEnterOnChange(ref, text, {
    opacity: 0.55,
    y: 2,
    scale: 0.92,
    durationMs: MOTION.base,
  });
  if (count <= 0) return null;
  return (
    <chakra.span
      ref={ref}
      data-cy={variant === "navigation" ? "nav-count" : "count-badge"}
      aria-hidden={variant === "navigation" || undefined}
      aria-label={ariaLabel}
      display="inline-flex"
      alignItems="center"
      justifyContent="center"
      minW="18px"
      h="18px"
      px="5px"
      borderRadius="full"
      fontSize="2xs"
      lineHeight="1"
      textStyle="numeric"
      flexShrink={0}
      {...VARIANTS[variant]}
    >
      {text}
    </chakra.span>
  );
});
