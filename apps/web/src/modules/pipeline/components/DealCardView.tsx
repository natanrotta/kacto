import { useSessionUserId } from "@/modules/auth";
import { CardLayoutContext } from "../context/cardLayout";
import { displayValue } from "@/modules/custom-fields";
import { formatShortDate } from "@/shared/utils/date/date";
import { Checkbox } from "@/design-system/primitives/checkbox";
import { memo, useContext } from "react";
import { Box, chakra, Flex, Icon, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Tooltip } from "@/design-system/primitives/tooltip";
import { TagChip } from "@/modules/contacts";
import type { DealCard } from "@/modules/pipeline/domain/entities/Pipeline";
import {
  contactLines,
  daysInStage,
  STAGE_AGE_COLORS,
  stageAge,
  stageAgeTone,
  visibleTags,
} from "@/modules/pipeline/utils/dealCard";
import {
  FiCheck,
  FiClock,
  FiExternalLink,
  FiTrash2,
  FiX,
} from "@/design-system/foundations/icons";
import {
  ActionMenu,
  type ActionMenuItem,
} from "@/design-system/actions/ActionMenu";
import { AssigneeAvatar } from "@/entities/assignees/AssigneeAvatar";
import { StatusBadge } from "@/design-system/data/StatusBadge";
import { formatCents, formatCentsCompact } from "@/shared/utils/currency/money";
import { ContactAvatar } from "./ContactAvatar";

export interface DealActions {
  selected?: boolean;
  onSelect?: (ids: string[]) => void;
  onOpen: (deal: DealCard) => void;
  onClose: (deal: DealCard, status: "WON" | "LOST") => void;
  onRemove: (deal: DealCard) => void;
}

interface DealCardViewProps extends DealActions {
  deal: DealCard;
  preview?: boolean;
  /** "Now", the same for every card of the board. */
  now: number;
}

/** A deal in its column: the contact on a tinted avatar, its e-mail or phone,
 *  up to two tags and, under a hairline, won or lost, who it is with and the
 *  time in the stage. */
export const DealCardView = memo(function DealCardView({
  deal,
  now,
  preview,
  selected,
  onSelect,
  onOpen,
  onClose,
  onRemove,
}: DealCardViewProps) {
  const { t } = useTranslation("pipeline");
  const { t: tc } = useTranslation("common");
  const fields = useContext(CardLayoutContext);
  const { shown, hidden } = visibleTags(deal, 2, fields);
  const assignee = fields.includes("assignee") ? deal.assignee : null;
  const sessionUserId = useSessionUserId();
  const assigneeLabel = assignee
    ? tc("assignee.current", {
        name:
          assignee.type === "user" && assignee.id === sessionUserId
            ? tc("assignee.you")
            : assignee.name,
      })
    : null;
  const lines = contactLines(deal, fields);
  const showAge = fields.includes("age");
  const value = fields.includes("value") ? deal.valueCents : null;
  const details = fields.flatMap((key) => {
    if (key === "createdAt")
      return [
        {
          key,
          label: t("cards.createdAt"),
          value: formatShortDate(deal.createdAt),
        },
      ];
    const answer = deal.cardValues?.[key];
    if (!answer) return [];
    const value = displayValue(answer, answer.value).trim();
    const label =
      t(key.startsWith("deal:") ? "cards.deal" : "cards.contact") +
      " · " +
      answer.label;
    return value ? [{ key, label, value }] : [];
  });
  const days = daysInStage(deal.stageEnteredAt, now);
  const age = stageAge(deal.stageEnteredAt, now);
  const ageColor = STAGE_AGE_COLORS[stageAgeTone(days)];
  const isOpen = deal.status === "OPEN";
  const items: ActionMenuItem[] = [
    {
      label: t("deals.menu.open"),
      icon: FiExternalLink,
      onClick: () => onOpen(deal),
    },
    ...(isOpen
      ? [
          {
            label: t("deals.menu.won"),
            icon: FiCheck,
            onClick: () => onClose(deal, "WON"),
          },
          {
            label: t("deals.menu.lost"),
            icon: FiX,
            onClick: () => onClose(deal, "LOST"),
          },
        ]
      : // A closed deal opens again from its modal (status or stage).
        []),
    {
      label: t("deals.menu.remove"),
      icon: FiTrash2,
      isDanger: true,
      onClick: () => onRemove(deal),
    },
  ];

  const menu = (
    <ActionMenu
      items={items}
      triggerLabel={t("deals.menu.label", { name: deal.contact.name })}
    />
  );

  return (
    <Stack
      as="article"
      aria-label={deal.contact.name}
      data-deal-card
      gap="2.5"
      p="3.5"
      pb="2.5"
      borderRadius="xl"
      borderWidth="1px"
      borderColor={selected ? "border.brand" : "border.subtle"}
      bg={selected ? "bg.brand.subtle" : "bg.surface"}
      boxShadow="xs"
      transition="border-color 0.15s, box-shadow 0.15s"
      _hover={{
        borderColor: selected ? "border.brand" : "border.default",
        boxShadow: "sm",
      }}
      data-cy="pipeline-deal"
    >
      <Flex align="center" gap="2.5" minW={0}>
        {onSelect ? (
          <Box
            inert={preview}
            display="inline-flex"
            onTouchStart={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <Checkbox
              size="sm"
              colorPalette="brand"
              checked={!!selected}
              onCheckedChange={() => onSelect([deal.id])}
              inputProps={{
                "aria-label": t("bulk.select", { name: deal.contact.name }),
              }}
            />
          </Box>
        ) : null}
        <ContactAvatar
          name={deal.contact.name}
          avatarRef={deal.contact.avatarRef}
        />
        <Box flex="1" minW={0}>
          <chakra.button
            as={preview ? "span" : "button"}
            type={preview ? undefined : "button"}
            display="block"
            maxW="full"
            textAlign="start"
            fontSize="sm"
            fontWeight="semibold"
            color="text.primary"
            lineHeight="1.35"
            truncate
            onClick={preview ? undefined : () => onOpen(deal)}
            _hover={{ textDecoration: "underline", textUnderlineOffset: "2px" }}
            data-cy="pipeline-deal-open"
          >
            {deal.contact.name}
          </chakra.button>
          {lines.map((line) => (
            <Text
              key={line}
              fontSize="xs"
              color="text.muted"
              lineHeight="1.4"
              title={line}
              truncate
            >
              {line}
            </Text>
          ))}
        </Box>
        {preview ? <Box inert>{menu}</Box> : menu}
      </Flex>
      {details.length > 0 && (
        <Stack gap="1" minW={0}>
          {details.map(({ key, label, value }) => (
            <Flex
              key={key}
              gap="2"
              justify="space-between"
              fontSize="xs"
              minW={0}
            >
              <Text title={label} color="text.muted" maxW="60%" truncate>
                {label}
              </Text>
              <Text
                title={value}
                color="text.primary"
                fontWeight="medium"
                truncate
              >
                {value}
              </Text>
            </Flex>
          ))}
        </Stack>
      )}
      {shown.length > 0 ? (
        <Flex gap="1" wrap="wrap" minW={0}>
          {shown.map((tag) => (
            <TagChip key={tag.id} label={tag.label} color={tag.color} />
          ))}
          {hidden > 0 ? (
            <Flex
              as="span"
              align="center"
              h="5"
              px="1.5"
              borderRadius="full"
              bg="bg.muted"
              fontSize="2xs"
              fontWeight="medium"
              color="text.secondary"
            >
              {t("deals.moreTags", { count: hidden })}
            </Flex>
          ) : null}
        </Flex>
      ) : null}
      {(!isOpen || value !== null || assignee || showAge) && (
        <Flex
          align="center"
          justify="space-between"
          gap="2"
          minW={0}
          pt="2"
          borderTopWidth="1px"
          borderColor="border.subtle"
        >
          {isOpen ? (
            value !== null ? (
              <Text
                fontSize="sm"
                fontWeight="semibold"
                color="text.primary"
                textStyle="numeric"
                truncate
                title={formatCents(value)}
                data-cy="pipeline-deal-value"
              >
                {formatCentsCompact(value)}
              </Text>
            ) : (
              <span />
            )
          ) : (
            <Flex align="center" gap="2" minW={0}>
              {deal.lostReason ? (
                // Why it was lost, on the badge's hover: the card stays short.
                <Tooltip
                  content={t("deals.card.lostReason", {
                    reason: deal.lostReason,
                  })}
                  positioning={{ placement: "top" }}
                  openDelay={200}
                >
                  <chakra.span
                    display="inline-flex"
                    tabIndex={0}
                    borderRadius="full"
                    data-cy="pipeline-deal-lost-reason"
                  >
                    <StatusBadge
                      status="error"
                      label={t(`deals.status.${deal.status}`)}
                    />
                  </chakra.span>
                </Tooltip>
              ) : (
                <StatusBadge
                  status={deal.status === "WON" ? "success" : "error"}
                  label={t(`deals.status.${deal.status}`)}
                />
              )}
            </Flex>
          )}
          <Flex align="center" gap="2" flexShrink={0}>
            {assignee && assigneeLabel ? (
              <Tooltip
                content={assigneeLabel}
                positioning={{ placement: "top" }}
                openDelay={200}
              >
                <chakra.span
                  display="inline-flex"
                  transition="transform 150ms var(--chakra-easings-bounce)"
                  _hover={{ transform: "scale(1.12)" }}
                  data-cy="pipeline-deal-assignee-avatar"
                >
                  <AssigneeAvatar
                    assignee={assignee}
                    name={assigneeLabel}
                    size={20}
                  />
                </chakra.span>
              </Tooltip>
            ) : null}
            {showAge && (
              <Flex
                align="center"
                gap="1"
                color={ageColor}
                title={t("deals.ageLabel", { count: days })}
                data-cy="pipeline-deal-age"
              >
                <Icon boxSize="3" aria-hidden>
                  <FiClock />
                </Icon>
                <Text
                  fontSize="xs"
                  fontWeight="medium"
                  fontVariantNumeric="tabular-nums"
                >
                  {t(`deals.ageShort.${age.unit}`, { count: age.count })}
                </Text>
              </Flex>
            )}
          </Flex>
        </Flex>
      )}
    </Stack>
  );
});
