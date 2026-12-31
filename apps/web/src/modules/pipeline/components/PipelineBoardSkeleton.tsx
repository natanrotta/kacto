import { Flex, Skeleton, Stack } from "@chakra-ui/react";
import {
  DelayedSkeleton,
  type SkeletonProps,
} from "@/design-system/feedback/DelayedSkeleton";
import { COLUMN_WIDTH } from "../hooks/useStageWindow";

/** The board while it loads: four columns of the same width. */
export function PipelineBoardSkeleton({ phase }: SkeletonProps) {
  return (
    <DelayedSkeleton phase={phase}>
      <Flex
        gap="3"
        overflow="hidden"
        aria-hidden
        data-cy="pipeline-board-skeleton"
      >
        {[0, 1, 2, 3].map((column) => (
          <Stack
            key={column}
            flex={`0 0 ${COLUMN_WIDTH}`}
            gap="2"
            p="2"
            borderRadius="12px"
            bg="bg.subtle"
          >
            <Skeleton h="6" w="50%" />
            <Skeleton h="20" />
            <Skeleton h="20" />
          </Stack>
        ))}
      </Flex>
    </DelayedSkeleton>
  );
}
