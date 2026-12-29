import { useEffect, useRef } from "react";
export function useInfiniteScroll({
  onLoadMore,
  failed,
  isLoading,
}: {
  onLoadMore: () => void;
  failed: boolean;
  isLoading: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const load = useRef(onLoadMore);
  useEffect(() => {
    load.current = onLoadMore;
  }, [onLoadMore]);

  // Observed again after each page: a sentinel still in view after a load
  // asks for the next one.
  useEffect(() => {
    const element = ref.current;
    if (
      failed ||
      isLoading ||
      !element ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }
    let root = element.parentElement;
    while (root && !/auto|scroll/.test(getComputedStyle(root).overflowY)) {
      root = root.parentElement;
    }
    let active = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (active && entries.some((entry) => entry.isIntersecting)) {
          active = false;
          observer.disconnect();
          load.current();
        }
      },
      { root, rootMargin: "200px" },
    );
    observer.observe(element);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [isLoading, failed]);

  return ref;
}
