import { Box } from "@chakra-ui/react";
import { useId } from "react";

/** A polished glass tile. The bag uses the brand accent, the rail stays flat. */
export function MarketplaceTile({ compact = false }: { compact?: boolean }) {
  const id = useId();
  return (
    <Box
      aria-hidden
      data-cy="marketplace-tile"
      position="relative"
      flexShrink={0}
      overflow="hidden"
      boxSize={compact ? "28px" : "36px"}
      borderRadius={compact ? "9px" : "11px"}
      color="bg.brand.solid"
      bg="bg.backdrop"
      bgImage="radial-gradient(90% 80% at 80% 118%, currentColor, transparent 80%), linear-gradient(150deg, color-mix(in srgb, currentColor 55%, white) -28%, color-mix(in srgb, currentColor 16%, transparent) 42%, transparent 65%)"
      boxShadow="inset 0 1px 1px {colors.border.rail-active}, inset 0 0 0 1px color-mix(in srgb, currentColor 38%, transparent), 0 3px 9px -4px color-mix(in srgb, currentColor 60%, transparent)"
      _after={{
        content: '""',
        position: "absolute",
        inset: 0,
        bgImage:
          "linear-gradient(112deg, transparent 34%, {colors.bg.brand.sheen} 50%, transparent 66%)",
        transform: "translateX(-120%)",
        pointerEvents: "none",
      }}
      css={{
        "@media (prefers-reduced-motion: no-preference)": {
          "a:is(:hover, :focus-visible) &::after": {
            transform: "translateX(120%)",
            transition: "transform 630ms ease",
          },
        },
      }}
    >
      <svg
        viewBox="0 0 40 40"
        width="100%"
        height="100%"
        fill="none"
        focusable="false"
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2=".55" y2="1">
            <stop stopColor="white" />
            <stop
              offset=".38"
              stopColor="color-mix(in srgb, currentColor 55%, white)"
            />
            <stop offset=".92" stopColor="currentColor" />
            <stop
              offset="1"
              stopColor="color-mix(in srgb, currentColor 82%, white)"
            />
          </linearGradient>
        </defs>
        <path
          d="M15 16v-3.5a5 5 0 0 1 10 0V16"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M10.3 16.1a3 3 0 0 1 3-2.7h13.4a3 3 0 0 1 3 2.7l1 11.3A4.2 4.2 0 0 1 26.5 32h-13a4.2 4.2 0 0 1-4.2-4.6Z"
          fill={`url(#${id})`}
          stroke="white"
          strokeOpacity=".45"
          strokeWidth=".7"
        />
        <path
          d="M20 16.8c.95 3.8 1.95 4.8 5.8 5.8-3.85 1-4.85 2-5.8 5.8-1-3.8-2-4.8-5.8-5.8 3.8-1 4.8-2 5.8-5.8Z"
          fill="var(--chakra-colors-bg-backdrop)"
          fillOpacity=".9"
        />
        <path
          d="M31.5 5.3c.45 2.2.95 2.7 3.2 3.2-2.25.5-2.75 1-3.2 3.2-.5-2.2-1-2.7-3.2-3.2 2.2-.5 2.7-1 3.2-3.2Z"
          fill="white"
        />
      </svg>
    </Box>
  );
}
