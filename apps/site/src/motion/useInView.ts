import { useEffect, useState, type RefObject } from "react";

/**
 * Whether the element is on screen. Autoplays use it to stop ticking when the
 * visitor has scrolled away (WCAG 2.2.2 asks that moving content can be
 * paused; off screen it simply should not run).
 */
export const useInView = (
  ref: RefObject<Element | null>,
  threshold = 0.2,
): boolean => {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) =>
        setInView(entry.isIntersecting && entry.intersectionRatio >= threshold),
      {
        threshold,
      },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, threshold]);
  return inView;
};
