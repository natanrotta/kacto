import { useState } from "react";
import { Box, Button, chakra, Flex, Link, Stack, Text } from "@chakra-ui/react";
import { MARKETPLACE_PART_KINDS } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { useFeature } from "@/core/access/FeatureContext";
import { TagChip } from "@/modules/contacts";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { KIND_ICONS } from "@/modules/marketplace/presentation/utils/kindIcons";
import { partPath } from "@/modules/marketplace/presentation/utils/partPath";
import { CheckboxField } from "@/shared/components/forms/CheckboxField";
import { FiChevronDown, FiChevronUp } from "@/shared/components/icons";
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
const HAS_NOTE: MarketplacePart["type"][] = [
  "pipeline",
  "email",
  "agent",
  "fieldTemplate",
];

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
  const [expanded, setExpanded] = useState<
    Partial<Record<MarketplacePart["type"], boolean>>
  >({});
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
    const isExpanded =
      expanded[type] ??
      (parts.length <= 8 ||
        parts.length === inside.length ||
        type === "pipeline");
    const Icon = KIND_ICONS[MARKETPLACE_PART_KINDS[type]];
    return (
      <Stack
        key={type}
        as="section"
        gap="3"
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="xl"
        p="3.5"
      >
        <Flex align="center" justify="space-between" gap="2" wrap="wrap">
          <chakra.button
            type="button"
            display="flex"
            alignItems="center"
            cursor="pointer"
            textAlign="start"
            gap="2"
            fontSize="md"
            fontWeight="semibold"
            flex="1"
            minW="140px"
            aria-expanded={isExpanded}
            onClick={() =>
              setExpanded((current) => ({ ...current, [type]: !isExpanded }))
            }
          >
            <Icon aria-hidden size={16} />
            {t(`sections.${type}`)}
            <Text
              as="span"
              fontSize="xs"
              color="text.muted"
              fontWeight="medium"
            >
              {isApplied || !open.length
                ? inside.length
                : `${open.filter(isIn).length}/${open.length}`}
            </Text>
            {isExpanded ? (
              <FiChevronUp aria-hidden />
            ) : (
              <FiChevronDown aria-hidden />
            )}
          </chakra.button>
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
        {isExpanded && (
          <Stack
            as="ul"
            gap="3"
            listStyleType="none"
            pt="3"
            borderTopWidth="1px"
            borderColor="border.subtle"
          >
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
                  {(part.isNew || part.type === "fieldTemplate") &&
                  HAS_NOTE.includes(part.type) ? (
                    // Under the name, past the tick and its gap.
                    <Box ps={isApplied ? undefined : "30px"}>
                      <PartNote part={part} pipelines={pipelines} />
                    </Box>
                  ) : null}
                </Stack>
                {part.isBlocked ? null : (
                  <PartState part={part} isApplied={isApplied} />
                )}
              </Flex>
            ))}
          </Stack>
        )}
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
