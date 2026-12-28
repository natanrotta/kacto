import { Box, Button, Flex, Link, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { useFeature } from "@/core/access/FeatureContext";
import { TagChip } from "@/modules/contacts";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { partPath } from "@/modules/marketplace/presentation/utils/partPath";
import { CheckboxField } from "@/shared/components/forms/CheckboxField";
import { PartNote } from "./PartNote";
import { PartState } from "./PartState";

/** The pieces that are only ticked, one section each. */
const SECTIONS = [
  "pipeline",
  "fieldTemplate",
  "lostReason",
  "tag",
  "email",
  "agent",
] as const;
/** Saying "new" on each of these tells nothing: they always are. */
const ALWAYS_NEW: MarketplacePart["type"][] = ["pipeline", "email", "agent"];
/** With something under the name. */
const HAS_NOTE: MarketplacePart["type"][] = [...ALWAYS_NEW, "fieldTemplate"];

interface PartListProps {
  parts: MarketplacePart[];
  isIn: (part: MarketplacePart) => boolean;
  onToggle: (keys: string[], isChosen: boolean) => void;
  isApplied: boolean;
}

/** What a model has inside: whether the account already has each piece, and a
 *  tick to leave it out. Once applied, what was created and where it is. */
export function PartList({ parts, isIn, onToggle, isApplied }: PartListProps) {
  const { t } = useTranslation("marketplace");
  const canSeeContacts = useFeature("CONTACTS");
  /** The ones an agent of the kit may follow. */
  const pipelines = parts.filter(
    (part) => part.type === "pipeline" && isIn(part),
  );
  return SECTIONS.map((type) => {
    const inside = parts.filter((part) => part.type === type);
    if (inside.length === 0) return null;
    const open = inside.filter((part) => !part.isBlocked);
    const isAllIn = open.every(isIn);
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
          {!isApplied && open.length > 1 ? (
            <Button
              size="xs"
              variant="ghost"
              aria-label={t(isAllIn ? "modal.noneOf" : "modal.allOf", {
                section: t(`sections.${type}`),
              })}
              onClick={() =>
                onToggle(
                  open.map(({ key }) => key),
                  !isAllIn,
                )
              }
            >
              {t(isAllIn ? "modal.none" : "modal.all")}
            </Button>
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
              align={HAS_NOTE.includes(part.type) ? "flex-start" : "center"}
              justify="space-between"
              gap="3"
            >
              <Stack gap="0.5" flex="1" minW={0}>
                {isApplied ? (
                  <PartLabel part={part} />
                ) : (
                  <CheckboxField
                    label={<PartLabel part={part} />}
                    checked={isIn(part)}
                    onChange={(isChosen) => onToggle([part.key], isChosen)}
                    disabled={part.isBlocked}
                  />
                )}
                {HAS_NOTE.includes(part.type) ? (
                  // Under the name, past the tick and its gap.
                  <Box ps={isApplied ? undefined : "30px"}>
                    <PartNote part={part} pipelines={pipelines} />
                  </Box>
                ) : null}
              </Stack>
              {part.isBlocked ||
              (ALWAYS_NEW.includes(part.type) && !isApplied) ? null : (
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
  if (part.type === "tag")
    return (
      <Flex minW={0}>
        <TagChip label={part.label} color={part.color} />
      </Flex>
    );
  const path = partPath(part);
  const name = (
    <Text as="span" fontSize="sm" color={path ? "text.link" : "text.primary"}>
      {part.label}
    </Text>
  );
  return path ? <RouterLink to={path}>{name}</RouterLink> : name;
}
