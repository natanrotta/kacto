import { Grid, Skeleton, Stack } from "@chakra-ui/react";
import {
  DelayedSkeleton,
  type SkeletonProps,
} from "@/design-system/feedback/DelayedSkeleton";

export function HomeSkeleton({ phase }: SkeletonProps) {
  return (
    <DelayedSkeleton phase={phase}>
      <Stack gap={{ base: 4, md: 5, xl: 6 }} aria-hidden>
        <Grid
          templateColumns={{ base: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" }}
          gap={{ base: 4, md: 5, xl: 6 }}
        >
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} h="32" borderRadius="2xl" />
          ))}
        </Grid>
        <Skeleton h="368px" borderRadius="2xl" />
      </Stack>
    </DelayedSkeleton>
  );
}
