// Soft bands of dots disappear behind the text column.
export const greenSurface = {
  position: "relative",
  isolation: "isolate",
  overflow: "hidden",
  background:
    "linear-gradient(136deg, #06281c 0%, #006537 42%, #00843d 81%, #82c884 100%)",
  "&::before": {
    content: '""',
    position: "absolute",
    inset: "-20%",
    zIndex: -1,
    backgroundImage:
      "radial-gradient(circle, rgba(255,255,255,.22) 24%, transparent 32%)",
    backgroundSize: "11px 11px",
    transform: "rotate(-16deg)",
    maskImage:
      "radial-gradient(ellipse at 78% 62%, transparent 15%, black 34%, transparent 54%)",
  },
} as const;
