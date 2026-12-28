import { Flex } from "@chakra-ui/react";
import { tagTint } from "@/modules/contacts";
import type { PipelineGroup } from "@/modules/pipeline/domain/entities/Pipeline";

interface GroupTileProps {
  group: Pick<PipelineGroup, "emoji" | "color">;
  size: "sm" | "md";
}

export function GroupTile({ group, size }: GroupTileProps) {
  return (
    <Flex
      as="span"
      aria-hidden
      align="center"
      justify="center"
      flexShrink={0}
      boxSize={size === "sm" ? "6" : "7"}
      borderRadius="md"
      bg={tagTint(group.color)}
      fontSize={size === "sm" ? "xs" : "sm"}
      lineHeight="1"
    >
      {group.emoji}
    </Flex>
  );
}
