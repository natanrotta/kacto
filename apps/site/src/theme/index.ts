import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react";
import { kactoThemeConfig } from "@kacto/theme";

const site = defineConfig({
  globalCss: {
    html: {
      scrollBehavior: "smooth",
      ...{ WebkitFontSmoothing: "antialiased" },
      textRendering: "optimizeLegibility",
    },
    body: { bg: "bg.surface", color: "text.primary" },
    ":focus-visible": {
      outline: "2px solid currentColor",
      outlineOffset: "4px",
    },
    "html, *, *::before, *::after": {
      "@media (prefers-reduced-motion: reduce)": {
        scrollBehavior: "auto !important",
        animationDuration: ".01ms !important",
        transitionDuration: ".01ms !important",
      },
    },
    "::selection": { bg: "bg.brand.subtle", color: "text.primary" },
  },
});

export const system = createSystem(defaultConfig, kactoThemeConfig, site);
