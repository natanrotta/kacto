# @kacto/theme

The Kacto design system as a Chakra UI v3 config fragment: palettes, semantic tokens, type, radii, elevation, motion and component recipes. It says what the brand looks like and nothing about a specific app: the only `globalCss` is the typography baseline and the reduced-motion switch, and there is no color-mode wiring.

Source-only: `main` points at `src/index.ts`, so consumers compile it like their own code and there is no build step.

## Use

```ts
import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react";
import { kactoThemeConfig } from "@kacto/theme";

const appConfig = defineConfig({ globalCss: { /* app-only */ } });

export const system = createSystem(defaultConfig, kactoThemeConfig, appConfig);
```

Import the font once, at the app's entry: `import "@kacto/theme/fonts";`

`createSystem` merges left to right, so the app layers its own config over the foundations without forking them. `apps/web/src/app/theme/index.ts` is the reference consumer.

## Kacto CRM

Both modes use a solid graphite rail. The active tab shares the page surface. Sinal is the light accent and Folha is the dark accent. The middle of each raised button carries the white label.

| Role | Light · Sinal | Dark · Folha |
|---|---|---|
| Action · `bg.brand.solid` | `#00843D` | `#477C0F` |
| Link · `text.brand` | `#007537` | `#AAEA64` |
| Notification · `bg.nav-dot` | `#00CD5D` | `#94D12F` |
| Page · `bg.canvas` | `#F6F6F7` | `#0A0A0B` |
| Panel · `bg.panel` | `#FFFFFF` | `#1B1B1D` |

## Structure

| File | Owns |
|---|---|
| `src/foundations/colors.ts` | The `neutral` ramp (a pure gray, ink `#0A0A0A` to paper `#FAFAFA`) and its `gray` alias |
| `src/foundations/semantic-tokens.ts` | Semantic colors (`bg.*`, `text.*`, `border.*`, `status.*`, `chat.*`, `fg.*`) and the elevation scale, each with a `_light` and a `_dark` value |
| `src/foundations/typography.ts` · `text-styles.ts` · `global-css.ts` | Families (Geist, Geist Mono), type scale, weights and letter spacing · text styles · typography and reduced-motion baseline |
| `src/foundations/radii.ts` · `animations.ts` | Radii · easings, keyframes and the motion of floating layers, dialogs and drawers |
| `src/foundations/recipes.ts` | `button`, `badge` (the pill), `heading`, `input`, `textarea`, `skeleton` and the shared `fieldBase` / `FIELD_HEIGHT` |
| `src/foundations/slot-recipes.ts` | `card`, `combobox`, `dialog`, `drawer`, `hoverCard`, `menu`, `numberInput`, `popover`, `select`, `tabs`, `tooltip` |
| `src/brand/` | Channel logos (`@kacto/theme/channels`) |
| `src/fonts.ts` | Self-hosted Geist Variable and Geist Mono (400, 500) files (`@kacto/theme/fonts`) |
| `src/index.ts` | `kactoThemeConfig` plus the individual foundations |

## Rules

- Components use semantic tokens only; a new visual need is a new semantic token here, never a hex value in an app.
- Every semantic token has a `_light` and a `_dark` value (never `base`: Chakra's own `_light` would win). Neutral surfaces carry the layout. Use the brand greens for actions and navigation, state colors for feedback, and violet for attention. The main text and surface pairs reach WCAG AA. `apps/web/src/app/theme/tokenContract.spec.ts` and `typographyContract.spec.ts` fail otherwise, and also when the app references a token this package no longer defines.
- A change here changes every screen: update the DEV gallery (`/dev/styleguide`) and the visual baselines (`yarn test:e2e --update-snapshots` in `apps/web`) in the same change.
