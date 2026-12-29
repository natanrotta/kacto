// A bright lip and reflected light keep the edge visible even on touch
// devices, where the site disables backdrop filters to reduce scroll cost.
export const liquidGlass = {
  backgroundColor: "rgba(14, 30, 48, .22)",
  backgroundImage:
    "linear-gradient(125deg, rgba(255,255,255,.22), transparent 35%, rgba(255,255,255,.06) 75%, rgba(255,255,255,.18))",
  backdropFilter: "blur(16px) saturate(165%)",
  boxShadow:
    "inset 0 1px 1px rgba(255,255,255,.64), inset 0 -1px 1px rgba(255,255,255,.26), inset 1px 0 5px rgba(255,255,255,.13), 0 6px 24px rgba(0,18,42,.12)",
} as const;
