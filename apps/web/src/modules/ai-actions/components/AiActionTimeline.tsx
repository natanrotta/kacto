import { Box, Flex, Text } from "@chakra-ui/react";

import { useAiActionTimelineController } from "@/modules/ai-actions/hooks/useAiActionTimelineController";
import { DOTS } from "@/modules/ai-actions/hooks/useAiActionTimelineController";
import type { AiActionTimelineProps } from "@/modules/ai-actions/hooks/useAiActionTimelineController";

/** "Andamento": what happened to the action, the oldest first, and what it
 *  still waits for. */
export function AiActionTimeline(props: AiActionTimelineProps) {
  const { steps } = useAiActionTimelineController(props);

  return (
    <Flex as="ol" direction="column" gap="2.5" data-cy="ai-action-timeline">
      {steps.map((step) => (
        <Flex as="li" key={step.id} align="flex-start" gap="2.5">
          <Box
            aria-hidden
            mt="6px"
            boxSize="7px"
            borderRadius="full"
            flexShrink={0}
            bg={DOTS[step.tone]}
          />
          <Flex direction="column" lineHeight="1.4" minW={0}>
            <Text fontSize="sm">{step.label}</Text>
            {step.at ? (
              <Text fontSize="xs" color="text.muted" textStyle="numeric">
                {step.at}
              </Text>
            ) : null}
          </Flex>
        </Flex>
      ))}
    </Flex>
  );
}
