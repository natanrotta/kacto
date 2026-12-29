import { memo, useId, useState } from "react";
import { Box, chakra, Flex, Icon, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiChevronDown } from "@/design-system/foundations/icons";
import {
  useInteractionReplies,
  replyPhase,
  type InstagramInteraction,
} from "@/modules/instagram";

interface InteractionRepliesProps {
  interaction: InstagramInteraction;
}

/**
 * Under an Instagram comment or mention, one quiet line: "N respostas", which
 * shows its answers so far. What can be done
 * about it is in the menu of its bubble. Nothing when there is nothing to
 * say. Every text here was written by somebody else: rendered as text.
 */
export const InteractionReplies = memo(function InteractionReplies({
  interaction,
}: InteractionRepliesProps) {
  const { t } = useTranslation("instagram");
  const [isOpen, setIsOpen] = useState(false);
  const listId = useId();
  const { replies, hasMore, loading, failed, load } =
    useInteractionReplies(interaction);
  if (replies.length === 0) return null;

  return (
    <Stack
      gap="1"
      alignSelf="flex-start"
      maxW="min(420px, 100%)"
      mt="1"
      data-cy="interaction-replies"
    >
      <Flex gap="2" align="center" fontSize="2xs" color="chat.meta">
        {replies.length > 0 ? (
          <chakra.button
            type="button"
            display="inline-flex"
            alignItems="center"
            gap="1"
            fontWeight="500"
            borderRadius="2xs"
            aria-expanded={isOpen}
            aria-controls={listId}
            onClick={() => setIsOpen((open) => !open)}
            _hover={{ color: "text.primary" }}
            _focusVisible={{
              outline: "2px solid",
              outlineColor: "border.focus",
              outlineOffset: "2px",
            }}
          >
            {hasMore
              ? t("repliesAtLeast", { count: replies.length })
              : t("repliesCount", { count: replies.length })}
            <Icon
              boxSize="3"
              aria-hidden
              transform={isOpen ? "rotate(180deg)" : undefined}
            >
              <FiChevronDown />
            </Icon>
          </chakra.button>
        ) : null}
      </Flex>
      <Stack
        as="ul"
        id={listId}
        hidden={!isOpen}
        display={isOpen ? "flex" : "none"}
        listStyleType="none"
        gap="1.5"
        ps="3"
        borderStartWidth="2px"
        borderColor="chat.in-border"
        aria-label={t("replies")}
      >
        {replies.map((reply) => (
          <Box as="li" key={reply.id}>
            <Text fontSize="2xs" color="chat.meta">
              {t(`replyKind.${reply.kind}`)} ·{" "}
              {t(`replyPhase.${replyPhase(reply.status)}`)}
            </Text>
            <Text
              fontSize="sm"
              color="chat.text"
              whiteSpace="pre-wrap"
              wordBreak="break-word"
            >
              {reply.text}
            </Text>
          </Box>
        ))}
        {hasMore && (
          <Box as="li">
            <chakra.button
              type="button"
              disabled={loading}
              aria-busy={loading}
              onClick={() => void load()}
              fontSize="xs"
              color="text.primary"
              textDecoration="underline"
            >
              {failed ? t("common:actions.retry") : t("moreReplies")}
            </chakra.button>
          </Box>
        )}
      </Stack>
    </Stack>
  );
});
