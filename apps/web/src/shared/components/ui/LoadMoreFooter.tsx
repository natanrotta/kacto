import { LoadingIndicator } from "@/shared/components/ui/LoadingIndicator";
import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { memo, useEffect, useRef } from "react";
import { Flex } from "@chakra-ui/react";
import { LoadMoreButton } from "./LoadMoreButton";

interface LoadMoreFooterProps {
  isLoading: boolean;
  failed: boolean;
  retryAt?: number;
  onLoadMore: () => void;
  /** For local batches, hide the button when automatic loading is available. */
  hideButton?: boolean;
}

/**
 * The end of a list that has more: it asks for the next page as it comes into
 * view, and keeps a button for whoever gets there by keyboard or without the
 * observer.
 */
export const LoadMoreFooter = memo(function LoadMoreFooter({
  isLoading,
  failed,
  retryAt = 0,
  hideButton = false,
  onLoadMore,
}: LoadMoreFooterProps) {
  const blocked = useRetryBlocked(failed ? retryAt : 0);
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

  if (
    hideButton &&
    !failed &&
    !isLoading &&
    typeof IntersectionObserver !== "undefined"
  ) {
    return <Flex ref={ref} aria-hidden h="1px" />;
  }

  return (
    <Flex ref={ref} justify="center" py="3" data-cy="contacts-load-more">
      {isLoading ? (
        <LoadingIndicator size="sm" muted />
      ) : (
        <LoadMoreButton
          variant="ghost"
          failed={failed}
          disabled={blocked}
          onLoadMore={onLoadMore}
        />
      )}
    </Flex>
  );
});
