import { useLayoutEffect, useRef } from "react";
import { Flex } from "@chakra-ui/react";
import { useLocation, useOutlet } from "react-router-dom";
import {
  EASE,
  MOTION,
  cancelAll,
  playComposite,
  useReducedMotion,
} from "@/design-system/motion";

/**
 * Keep cached pages readable from the first frame. Moving the entire page
 * would also move sticky headers and skew measurements of the board and
 * virtual lists. The individual sections own their travel.
 *
 * The shell's scroll root outlives the routes, so it goes back to the top with
 * each new page. The box is a flex column that grows, so a page can fill the
 * height left in the panel.
 */
export function PageTransition({
  pageOf = (pathname) => pathname,
}: {
  pageOf?: (pathname: string) => string;
}) {
  const { pathname } = useLocation();
  const page = pageOf(pathname);
  const reduced = useReducedMotion();
  const outlet = useOutlet();
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const scrollRoot = root.closest("[data-app-scroll]");
    if (scrollRoot) scrollRoot.scrollTop = 0;
  }, [page]);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const animations = reduced
      ? []
      : playComposite(
          root,
          { opacity: 0.65 },
          { opacity: 1 },
          {
            durationMs: MOTION.fast,
            easing: EASE.soft,
          },
        );
    return () => cancelAll(animations);
  }, [page, reduced]);

  return (
    <Flex
      key={page}
      ref={rootRef}
      direction="column"
      flex="1 0 auto"
      data-cy="page-transition"
    >
      {outlet}
    </Flex>
  );
}
