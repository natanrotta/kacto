import { Flex, Link, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { useFeature } from "@/core/access/FeatureContext";
import { TagChip } from "@/modules/contacts";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { partPath } from "@/modules/marketplace/presentation/utils/partPath";
import { CheckboxField } from "@/shared/components/forms/CheckboxField";
import { PartState } from "./PartState";

/** The pieces that are only ticked, one section each. */
const SECTIONS = ["fieldTemplate", "lostReason", "tag"] as const;

interface PartListProps {
  parts: MarketplacePart[];
  isIn: (part: MarketplacePart) => boolean;
  onToggle: (key: string, isChosen: boolean) => void;
  isApplied: boolean;
}

/** What a model has inside: whether the account already has each piece, and a
 *  tick to leave it out. Once applied, what was created and where it is. */
export function PartList({ parts, isIn, onToggle, isApplied }: PartListProps) {
  const { t } = useTranslation("marketplace");
  const canSeeContacts = useFeature("CONTACTS");
  return SECTIONS.map((type) => {
    const inside = parts.filter((part) => part.type === type);
    if (inside.length === 0) return null;
    const isBlocked = inside.some((part) => part.isBlocked);
    return (
      <Stack key={type} as="section" gap="2.5">
        <Flex align="center" justify="space-between" gap="3">
          <Text as="h3" textStyle="label" color="text.primary">
            {t(`sections.${type}`)}
          </Text>
          {isApplied && type === "tag" && canSeeContacts ? (
            <Link asChild fontSize="sm" color="text.link">
              <RouterLink to={ROUTE_PATHS.contactTags}>
                {t("modal.seeTags")}
              </RouterLink>
            </Link>
          ) : null}
        </Flex>
        {isBlocked ? (
          <Text textStyle="caption" color="text.muted">
            {t(`blocked.${type}`)}
          </Text>
        ) : null}
        <Stack as="ul" gap="2.5" listStyleType="none">
          {inside.map((part) => (
            <Flex
              as="li"
              key={part.key}
              align={part.type === "fieldTemplate" ? "flex-start" : "center"}
              justify="space-between"
              gap="3"
            >
              {isApplied ? (
                <PartLabel part={part} />
              ) : (
                <CheckboxField
                  label={<PartLabel part={part} />}
                  checked={isIn(part)}
                  onChange={(isChosen) => onToggle(part.key, isChosen)}
                  disabled={part.isBlocked}
                />
              )}
              {part.isBlocked ? null : (
                <PartState part={part} isApplied={isApplied} />
              )}
            </Flex>
          ))}
        </Stack>
      </Stack>
    );
  });
}

function PartLabel({ part }: { part: MarketplacePart }) {
  const { t } = useTranslation("marketplace");
  if (part.type === "tag")
    return <TagChip label={part.label} color={part.color} />;
  const path = partPath(part);
  const name = (
    <Text as="span" fontSize="sm" color={path ? "text.link" : "text.primary"}>
      {part.label}
    </Text>
  );
  if (part.type !== "fieldTemplate") return name;
  return (
    <Stack as="span" gap="0.5" minW={0}>
      {path ? <RouterLink to={path}>{name}</RouterLink> : name}
      {/* One the account already has may be another thing by now. */}
      {part.isNew ? (
        <Text as="span" textStyle="caption" color="text.muted">
          {t(`records.${part.record}`)}
          {": "}
          {part.fields.map(({ label }) => label).join(", ")}
        </Text>
      ) : null}
    </Stack>
  );
}
