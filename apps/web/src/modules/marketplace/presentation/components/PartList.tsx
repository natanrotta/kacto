import { Flex, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { TagChip } from "@/modules/contacts";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { CheckboxField } from "@/shared/components/forms/CheckboxField";
import { PartState } from "./PartState";

/** The pieces that are only ticked, one section each. */
const SECTIONS = ["lostReason", "tag"] as const;

interface PartListProps {
  parts: MarketplacePart[];
  skipped: ReadonlySet<string>;
  onToggle: (key: string, isChosen: boolean) => void;
  isApplied: boolean;
}

/** The lost reasons and tags of a model: whether the account already has
 *  each, and a tick to leave it out. Once applied, what was created. */
export function PartList({
  parts,
  skipped,
  onToggle,
  isApplied,
}: PartListProps) {
  const { t } = useTranslation("marketplace");
  return SECTIONS.map((type) => {
    const inside = parts.filter((part) => part.type === type);
    if (inside.length === 0) return null;
    return (
      <Stack key={type} as="section" gap="2.5">
        <Text as="h3" textStyle="label" color="text.primary">
          {t(`sections.${type}`)}
        </Text>
        <Stack as="ul" gap="2.5" listStyleType="none">
          {inside.map((part) => (
            <Flex
              as="li"
              key={part.key}
              align="center"
              justify="space-between"
              gap="3"
            >
              {isApplied ? (
                <PartLabel part={part} />
              ) : (
                <CheckboxField
                  label={<PartLabel part={part} />}
                  checked={!skipped.has(part.key)}
                  onChange={(isChosen) => onToggle(part.key, isChosen)}
                />
              )}
              <PartState part={part} isApplied={isApplied} />
            </Flex>
          ))}
        </Stack>
      </Stack>
    );
  });
}

function PartLabel({ part }: { part: MarketplacePart }) {
  if (part.type === "tag")
    return <TagChip label={part.label} color={part.color} />;
  return (
    <Text as="span" fontSize="sm" color="text.primary">
      {part.label}
    </Text>
  );
}
