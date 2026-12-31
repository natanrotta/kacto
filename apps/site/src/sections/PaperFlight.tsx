import { useId, useLayoutEffect, useRef, type RefObject } from "react";
import { useReducedMotion } from "motion/react";

// The ribbon and the folded paper use the same arc length. The flight path
// is measured in screen pixels so a loop stays round in portrait as well.
export function PaperFlight({
  progress,
}: {
  progress: RefObject<{ value: number }>;
}) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const scene = svg.current!;
    const track = scene.querySelector<SVGPathElement>(".flightRoute")!;
    const reveal = scene.querySelector<SVGPathElement>(".flightMask")!;
    const plane = scene.querySelector<SVGGElement>(".glider")!;
    const wings = Array.from(scene.querySelectorAll("polygon"));
    let length = 0,
      scale = 1,
      raf = 0,
      visible = false;
    function render(ms: number) {
      const t = reduced ? 0 : ms / 1000;
      const u = progress.current.value;
      const offset = length * (0.183 + 0.77 * u) + Math.sin(t * 1.5) * 5;
      const at = track.getPointAtLength(offset);
      const ahead = track.getPointAtLength(offset + 1);
      const angle = Math.atan2(ahead.y - at.y, ahead.x - at.x);
      const bend = track.getPointAtLength(offset + scale * 29);
      const turn = Math.sin(Math.atan2(bend.y - at.y, bend.x - at.x) - angle);
      const bank =
        0.51 * Math.sin(u * 16 + 0.7) + 0.13 * Math.cos(2.8 * t) + turn * 0.75;
      const pitch = 0.38 + 0.12 * Math.cos(u * 24) + 0.07 * Math.sin(t * 2);
      const size =
        scale * (0.94 + 0.16 * Math.cos(u * 13) + 0.025 * Math.sin(t * 1.8));
      const y = at.y + 5 * scale * Math.sin(t * 2.2);
      plane.setAttribute(
        "transform",
        "translate(" +
          at.x +
          " " +
          y +
          ") rotate(" +
          ((angle * 180) / Math.PI + 3 * Math.cos(t * 1.8)) +
          ") scale(" +
          size +
          ")",
      );
      // Project the two wings and central fold as the nose banks into a turn.
      function point(x: number, y: number, z: number) {
        const depth = y * Math.sin(bank) + z * Math.cos(bank);
        const side = y * Math.cos(bank) - z * Math.sin(bank);
        const perspective = 360 / (360 + depth);
        return [
          (x + side * 0.18) * perspective,
          (side * Math.cos(pitch) + depth * Math.sin(pitch)) * perspective,
        ].join(",");
      }
      const nose = point(63, 0, 0),
        left = point(-54, -40, 0),
        right = point(-54, 40, 0);
      const crease = point(-39, -5, 1),
        ridge = point(-33, 6, 1),
        keel = point(-40, 1, 35);
      const faces = [
        [nose, left, crease],
        [nose, crease, keel],
        [nose, keel, ridge],
        [nose, ridge, right],
      ];
      wings.forEach((wing, i) =>
        wing.setAttribute("points", faces[i].join(" ")),
      );
      reveal.setAttribute(
        "stroke-dashoffset",
        String(length - offset + size * 33),
      );
      if (visible && !reduced) raf = requestAnimationFrame(render);
    }
    function measure() {
      const { width: w, height: h } = scene.getBoundingClientRect();
      if (!w || !h) return;
      const r = Math.min(w * 0.107, h * 0.35);
      const x = w * 0.51,
        y = h * 0.5;
      const path = [
        "M",
        -w * 0.13,
        h * 0.62,
        "C",
        w * 0.05,
        h * 0.82,
        w * 0.13,
        h * 0.03,
        w * 0.26,
        h * 0.32,
        "S",
        x - r * 0.4,
        y + r * 0.8,
        x + r * 0.56,
        y,
        "C",
        x + 1.49 * r,
        y - 1.03 * r,
        x - 0.58 * r,
        y - 1.31 * r,
        x - 0.26 * r,
        y - 0.12 * r,
        "C",
        x + r * 0.23,
        y + 1.32 * r,
        w * 0.73,
        h * 0.78,
        w * 0.8,
        h * 0.45,
        "S",
        w * 0.91,
        h * 0.12,
        w * 1.02,
        h * 0.36,
      ].join(" ");
      track.setAttribute("d", path);
      reveal.setAttribute("d", path);
      length = track.getTotalLength();
      scale = Math.max(0.51, Math.min(1.22, w / 1240, h / 190));
      reveal.setAttribute("stroke-dasharray", length + " " + length);
      cancelAnimationFrame(raf);
      render(performance.now());
    }
    const resize = new ResizeObserver(measure);
    resize.observe(scene);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) measure();
    });
    observer.observe(scene);
    measure();
    return () => {
      resize.disconnect();
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [progress, reduced]);
  return (
    <svg ref={svg} className="flight" fill="none" aria-hidden>
      <defs>
        <mask id={id} x="-30%" width="160%" y="-50%" height="200%">
          <path className="flightMask" stroke="white" strokeWidth="7" />
        </mask>
      </defs>
      <path
        className="flightRoute"
        mask={"url(#" + id + ")"}
        stroke="currentColor"
        strokeDasharray="5 10"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <g
        className="glider"
        stroke="#18332d"
        strokeWidth="2.5"
        strokeLinejoin="round"
      >
        <g
          className="gusts"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="1.7"
        >
          <path d="M-86 -17h21" />
          <path d="M-102 19h25" />
          <path d="M-87 28h9" />
        </g>
        <polygon fill="white" />
        <polygon fill="#1e3b33" />
        <polygon fill="#789889" />
        <polygon fill="#f6fbff" />
      </g>
    </svg>
  );
}
