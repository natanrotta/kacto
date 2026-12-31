import { Box, Grid, Skeleton } from "@chakra-ui/react";
import {
  DelayedSkeleton,
  type SkeletonProps,
} from "@/design-system/feedback/DelayedSkeleton";

export function CatalogSkeleton({
  phase,
  showBanner,
}: SkeletonProps & { showBanner: boolean }) {
  return (
    <Box overflow="hidden">
      <DelayedSkeleton phase={phase}>
        <Grid
          templateColumns="repeat(auto-fill,minmax(min(100%, 260px), 1fr))"
          gap="4"
          aria-hidden
          data-cy="marketplace-skeleton"
        >
          {showBanner && (
            <Skeleton gridColumn="1/-1" h="230px" borderRadius="2xl" />
          )}
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} h="210px" borderRadius="xl" />
          ))}
        </Grid>
      </DelayedSkeleton>
    </Box>
  );
}
