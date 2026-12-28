import { useEffect, useRef, useState } from "react";
import { chakra, Portal } from "@chakra-ui/react";
import { canAnimate, useReducedMotion } from "@/design-system/motion";

const DURATION = 4.2;
const COLORS = [
  "agent-0",
  "agent-1",
  "agent-2",
  "agent-4",
  "agent-5",
  "bg-nav-dot",
];

function celebrate(canvas: HTMLCanvasElement, finish: () => void) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    finish();
    return;
  }
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = Math.min(window.devicePixelRatio, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const style = getComputedStyle(canvas);
  const colors = COLORS.map((name) =>
    style.getPropertyValue(`--chakra-colors-${name}`).trim(),
  );
  const random = Math.random;
  const count = Math.min(480, Math.max(160, Math.round(width / 3.6)));

  // Two pairs of angled cannons, followed by a slower shower from above.
  const pieces = Array.from({ length: count }, (_, i) => {
    const rain = i >= count * 0.65;
    const left = i % 2 === 0;
    return {
      color: colors[Math.floor(random() * colors.length)],
      start: rain
        ? 0.45 + random() * 1.15
        : (i < count * 0.4 ? 0 : 0.62) + random() * 0.16,
      x: rain ? random() : left ? 0.055 : 0.945,
      y: rain ? -0.04 : 0.87,
      reach: rain
        ? random() * 0.15 - 0.075
        : (left ? 1 : -1) * (random() * 0.68 - 0.04),
      lift: rain ? 0 : 0.64 + random() * 0.74,
      fall: 0.32 + random() * 0.19,
      phase: random() * Math.PI * 2,
      spin: (random() - 0.5) * 14,
      size: (5 + random() * 6) * (width < 640 ? 0.72 : 1),
      star: i % 8 === 0,
    };
  });
  const star = new Path2D(
    "M0 -1 Q.14 -.14 1 0 Q.14 .14 0 1 Q-.14 .14 -1 0 Q-.14 -.14 0 -1Z",
  );
  let frame: number;
  const start = performance.now();
  const draw = (now: number) => {
    const elapsed = (now - start) / 1000;
    if (elapsed >= DURATION) {
      finish();
      return;
    }
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = Math.min(1, (DURATION - elapsed) / 0.55);
    for (const p of pieces) {
      const t = elapsed - p.start;
      if (t < 0) continue;
      // Air resistance rapidly slows the initial burst. Paper flutters as it falls.
      const launch = 1 - Math.exp(-4 * t);
      const x =
        width * (p.x + p.reach * launch) +
        28 * launch * Math.sin(p.phase + 4 * t);
      const y = height * (p.y - p.lift * launch + p.fall * t);
      if (y < -20 || y > height + 20) continue;
      const size = p.size * scale;
      ctx.setTransform(size, 0, 0, size, x * scale, y * scale);
      ctx.rotate(p.phase + p.spin * t);
      ctx.fillStyle = p.color;
      if (p.star) {
        ctx.fill(star);
      } else {
        ctx.scale(0.2 + 0.8 * Math.abs(Math.cos(8 * t + p.phase)), 1);
        ctx.fillRect(-0.5, -0.9, 1, 1.8);
      }
    }
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

/** One canvas above the dialog, only after a successful installation. */
export function InstallationConfetti() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [finished, setFinished] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!canvas.current || reduced || !canAnimate()) return;
    return celebrate(canvas.current, () => setFinished(true));
  }, [reduced]);

  if (finished || reduced || !canAnimate()) return null;
  return (
    <Portal>
      <chakra.canvas
        ref={canvas}
        aria-hidden
        data-cy="marketplace-confetti"
        position="fixed"
        inset="0"
        w="full"
        h="full"
        zIndex="max"
        pointerEvents="none"
      />
    </Portal>
  );
}
