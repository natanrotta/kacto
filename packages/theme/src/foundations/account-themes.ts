import { semanticTokens } from "./semantic-tokens";

// Solid fills carry white labels. Ink is for links on light surfaces,
// the lighter tint for links on dark surfaces and the navigation rail.
export const accountAccents = {
  default: {
    solid: semanticTokens.colors.bg.brand.solid.value._light,
    ink: semanticTokens.colors.text.brand.value._light,
    tint: semanticTokens.colors.text.brand.value._dark,
  },
  ocean: { solid: "#036b98", ink: "#075b83", tint: "#68caff" },
  teal: { solid: "#08766f", ink: "#08635b", tint: "#54d6c2" },
  forest: { solid: "#207338", ink: "#17642e", tint: "#83d993" },
  indigo: { solid: "#4945c9", ink: "#4039b0", tint: "#a7abff" },
  violet: { solid: "#7236ce", ink: "#6028b6", tint: "#c5a2ff" },
  orchid: { solid: "#a329ab", ink: "#902193", tint: "#ea9bff" },
  berry: { solid: "#bb246c", ink: "#a51f5e", tint: "#ff97c7" },
  ruby: { solid: "#be2345", ink: "#a11936", tint: "#ff93a8" },
  wine: { solid: "#82264d", ink: "#731a40", tint: "#e89dbb" },
  slate: { solid: "#46556d", ink: "#384860", tint: "#b1c4e3" },
} as const;

/** Override only brand tokens. Leave status, chat and personal color mode intact. */
export function accountThemeVariables(
  theme: keyof typeof accountAccents,
  mode: "light" | "dark",
): Record<string, string> {
  if (theme === "default") return {};
  const { solid, ink, tint } = accountAccents[theme];
  const dark = mode === "dark";
  const text = dark ? tint : ink;
  const wash = (amount: number) =>
    `color-mix(in srgb, ${dark ? tint : solid} ${amount}%, transparent)`;
  const edge = `color-mix(in srgb, ${solid} 85%, black)`;
  const rim = `0 0 0 1px ${edge}, 0 8px 18px -8px ${wash(40)}`;
  return {
    "--chakra-colors-bg-brand-solid": solid,
    "--chakra-colors-bg-brand-solid-hover": ink,
    "--chakra-colors-bg-brand-solid-active": edge,
    "--chakra-colors-bg-brand-from": `color-mix(in srgb, ${solid} 75%, white)`,
    "--chakra-colors-bg-brand-to": edge,
    "--chakra-colors-bg-brand-subtle": wash(10),
    "--chakra-colors-bg-brand-subtle-hover": wash(16),
    "--chakra-colors-bg-brand-emphasis": text,
    "--chakra-colors-text-brand": text,
    "--chakra-colors-text-link": text,
    "--chakra-colors-border-brand": dark ? tint : solid,
    "--chakra-colors-border-focus": dark ? tint : solid,
    "--chakra-colors-brand-solid": solid,
    "--chakra-colors-brand-fg": text,
    "--chakra-colors-brand-muted": wash(16),
    "--chakra-colors-brand-subtle": wash(10),
    "--chakra-colors-brand-emphasized": wash(24),
    "--chakra-colors-brand-focus-ring": dark ? tint : solid,
    "--chakra-colors-bg-rail-tint": wash(20),
    "--chakra-colors-bg-backdrop-tint": wash(15),
    "--chakra-colors-bg-nav-dot": tint,
    "--chakra-shadows-shadow-solid": rim,
    "--chakra-shadows-shadow-tile": rim,
    "--chakra-shadows-shadow-selected": `0 0 0 1px ${text}, 0 8px 20px -12px ${wash(40)}`,
    "--chakra-shadows-shadow-nav-dot": `0 0 10px ${tint}`,
    "--chakra-shadows-input-focus": `0 0 0 4px ${wash(18)}`,
  };
}
