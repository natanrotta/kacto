import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react";
import { kactoThemeConfig } from "@kacto/theme";
import { below } from "./breakpoints";
import { PAGE_BOTTOM_ROOM } from "./tabBar";

const site = defineConfig({
  globalCss: {
    html: {
      scrollBehavior: "smooth",
      ...{ WebkitFontSmoothing: "antialiased" },
      textRendering: "optimizeLegibility",
    },
    body: { bg: "bg.surface", color: "text.primary" },
    "section[id]": {
      scrollMarginTop: "84px",
      [below[1000]]: { scrollMarginTop: "0" },
    },
    "#root": { [below[1000]]: { paddingBottom: PAGE_BOTTOM_ROOM } },
    "*, *::before, *::after": {
      "@media (pointer: coarse)": { backdropFilter: "none !important" },
    },
    ":focus-visible": {
      outline: "2px solid currentColor",
      outlineOffset: "4px",
    },
    "::selection": { bg: "bg.brand.subtle", color: "text.primary" },
  },
  theme: {
    keyframes: {
      "site-hero-word": {
        from: { opacity: 0, transform: "translateY(.45em)" },
      },
      "site-hero-rise": { from: { opacity: 0, transform: "translateY(16px)" } },
      "site-film-in": { from: { opacity: 0, transform: "scale(.98)" } },
    },
    tokens: {
      colors: {
        ink: { value: "#0c1512" },
        onInk: {
          DEFAULT: { value: "#ffffff" },
          soft: { value: "#bed1c7" },
          border: { value: "rgba(255,255,255,.13)" },
        },
        leaf: { value: "#b0ec84" },
      },
      shadows: {
        glassBar: {
          value:
            "inset 0 1px 1px #fff, 0 1px 2px rgba(16,24,40,.08), 0 16px 40px -18px rgba(8,44,30,.32)",
        },
        card: {
          value:
            "0 1px 2px rgba(10,30,20,.04), 0 16px 36px -22px rgba(16,40,30,.22)",
        },
        panel: {
          value:
            "0 1px 2px rgba(10,30,20,.06),0 26px 66px -28px rgba(4,31,16,.35)",
        },
      },
    },
  },
});

export const system = createSystem(defaultConfig, kactoThemeConfig, site);
