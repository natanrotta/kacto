import { Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { AgentPartBody } from "./AgentPartBody";
import { EmailPartDetails } from "./EmailPartDetails";
import { PartDetails } from "./PartDetails";

interface PartNoteProps {
  part: MarketplacePart;
  /** The pipelines that come with it, under the names they get. */
  pipelines: MarketplacePart[];
}

/** Under the name of a piece: what is in it. */
export function PartNote({ part, pipelines }: PartNoteProps) {
  const { t } = useTranslation("marketplace");
  /** One the account already has may be another thing by now: its fields are
   *  not told. */
  const fieldsNote = ({
    isArchived,
    isNew,
    fields,
    record,
  }: Extract<MarketplacePart, { type: "fieldTemplate" }>) => {
    if (isArchived) return t("fields.archived");
    if (!isNew) return null;
    return `${t(`records.${record}`)}: ${fields.map(({ label }) => label).join(", ")}`;
  };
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
