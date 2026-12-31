import {
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Flex } from "@chakra-ui/react";
import { useLocation, useOutlet } from "react-router-dom";
import { LoadingScope } from "@/design-system/motion";
import { RouteContentSkeleton } from "./RouteContentSkeleton";

export function PageTransition({
  pageOf = (pathname) => pathname,
  inShell = false,
}: {
  pageOf?: (pathname: string) => string;
  inShell?: boolean;
}) {
  const { pathname } = useLocation();
  const page = pageOf(pathname);
  const outlet = useOutlet();

  // A new boundary can show the destination while its code loads. Edits,
  // filters and tabs on the same page keep their tree and scroll position.
  return (
    <PageFrame key={page}>
      {inShell ? (
        <Suspense fallback={<RouteContentSkeleton page={page} />}>
          {outlet}
        </Suspense>
      ) : (
        outlet
      )}
    </PageFrame>
  );
}

function PageFrame({ children }: { children: ReactNode }) {
  const [scope] = useState(() => ({
    regions: new Map(),
    entered: performance.now(),
  }));
  const rootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const scrollRoot = rootRef.current?.closest("[data-app-scroll]");
    if (scrollRoot) scrollRoot.scrollTop = 0;
  }, []);

  return (
    <Flex
      ref={rootRef}
      direction="column"
      flex="1 0 auto"
      data-cy="page-transition"
    >
      <LoadingScope.Provider value={scope}>{children}</LoadingScope.Provider>
    </Flex>
  );
}
