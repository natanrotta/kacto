import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { loadMotion } from "./gsap";

// Let GSAP own the transform during pointer interaction, then restore CSS transitions.
export const useMagnetic = <T extends HTMLElement = HTMLAnchorElement>(
  strength = 6,
) => {
  const ref = useRef<T>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    if (!(window.matchMedia?.("(hover: hover)").matches ?? false)) return;
    let live = true;
    let cleanup = () => {};
    void loadMotion().then(({ gsap }) => {
      if (!live) return;
      const toX = gsap.quickTo(el, "x", { duration: 0.5, ease: "power3.out" });
      const toY = gsap.quickTo(el, "y", { duration: 0.5, ease: "power3.out" });
      const release = () => {
        el.style.willChange = "";
        el.style.transition = "";
        gsap.set(el, { clearProps: "transform" });
      };
      const onEnter = () => {
        el.style.willChange = "transform";
        el.style.transition = "none";
      };
      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        toX(((e.clientX - r.left) / r.width - 0.5) * strength * 2);
        toY(((e.clientY - r.top) / r.height - 0.5) * strength * 2);
      };
      const onLeave = () => {
        gsap.to(el, {
          x: 0,
          y: 0,
          duration: 0.7,
          ease: "elastic.out(1, 0.5)",
          onComplete: release,
        });
      };
      el.addEventListener("pointerenter", onEnter);
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerleave", onLeave);
      cleanup = () => {
        el.removeEventListener("pointerenter", onEnter);
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerleave", onLeave);
        gsap.killTweensOf(el);
        release();
      };
    });
    return () => {
      live = false;
      cleanup();
    };
  }, [reduced, strength]);

  return ref;
};
