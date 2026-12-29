import { DelayedSkeleton } from "./DelayedSkeleton";
import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";
import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { useInfiniteScroll } from "./useInfiniteScroll";
import { memo } from "react";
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
  const ref = useInfiniteScroll({ onLoadMore, isLoading, failed });
  if (
    hideButton &&
    !failed &&
    !isLoading &&
    typeof IntersectionObserver !== "undefined"
  ) {
    return <Flex ref={ref} aria-hidden h="1px" />;
  }

  return (
    <Flex
      ref={ref}
      justify="center"
      align="center"
      minH="50px"
      py="3"
      data-cy="contacts-load-more"
    >
      {isLoading ? (
        <DelayedSkeleton>
          <LoadingIndicator size="sm" muted />
        </DelayedSkeleton>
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
