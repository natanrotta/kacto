import { Text } from "@chakra-ui/react";

import { AgentPartBody } from "@/modules/marketplace/components/AgentPartBody";
import { EmailPartDetails } from "@/modules/marketplace/components/EmailPartDetails";
import { PartDetails } from "@/modules/marketplace/components/PartDetails";
import { usePartNoteController } from "@/modules/marketplace/hooks/usePartNoteController";
import type { PartNoteProps } from "@/modules/marketplace/hooks/usePartNoteController";

/** Under the name of a piece: what is in it. */
export function PartNote(props: PartNoteProps) {
  const { part, pipelines, fieldsNote } = usePartNoteController(props);

  switch (part.type) {
    case "pipeline":
      return (
        <Text textStyle="caption" color="text.muted">
          {part.stages.map(({ name }) => name).join(" › ")}
        </Text>
      );
    case "fieldTemplate":
      return (
        <Text textStyle="caption" color="text.muted">
          {fieldsNote(part)}
        </Text>
      );
    case "email":
      return <EmailPartDetails part={part} />;
    case "agent":
      return (
        <PartDetails of="agents" name={part.label} note={part.description}>
          {part.setup ? (
            <AgentPartBody
              part={part}
              followed={pipelines
                .filter(({ key }) => part.follows?.includes(key))
                .map(({ label }) => label)}
            />
          ) : null}
        </PartDetails>
      );
    default:
      return null;
  }
}
