import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  useContactRecordList,
  type ContactRecordQuery,
} from "../hooks/useContactRecordList";
import { Box, Flex, Icon, Skeleton, Stack, Text } from "@chakra-ui/react";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { FiClock, FiChevronRight } from "@/design-system/foundations/icons";
import { tagTint, tagColorToken } from "../utils/tagColors";

export function ContactRecordList({
  query,
  name,
  children,
  error,
  empty,
}: {
  query: ContactRecordQuery;
  name: string;
  children: ReactNode[];
  error: { title: string; description: string; retryLabel: string };
  empty: ReactNode;
}) {
  const { phase, more, retry } = useContactRecordList(query);
  if (phase !== "ready") {
    return (
      <DelayedSkeleton phase={phase}>
        <Stack gap="2" data-cy={`${name}-loading`}>
          <Skeleton h="14" borderRadius="lg" />
          <Skeleton h="14" borderRadius="lg" />
        </Stack>
      </DelayedSkeleton>
    );
  }
  const failure = <RetryNotice {...error} {...retry} />;
  if (!query.data || (query.isRefetchError && !children.length)) return failure;
  if (!children.length) return empty;
  return (
    <Stack as="ul" gap="2" listStyleType="none" data-cy={name}>
      {query.isRefetchError && <Box as="li">{failure}</Box>}
      {children}
      {more && (
        <Box as="li">
          <LoadMoreFooter {...more} />
        </Box>
      )}
    </Stack>
  );
}

/** Only records with a destination have a hover state, a link and a chevron. */
export function ContactRecordCard({
  to,
  name,
  icon,
  color,
  context,
  title,
  detail,
  children,
}: {
  to?: string;
  name: string;
  icon: ReactNode;
  color: string;
  context: string | null;
  title: string;
  detail: string;
  children: ReactNode;
}) {
  // The chat panel can be narrow even on desktop. Let long titles and times
  // run underneath the badge when a read-only card has little room.
  const compact = "@container (max-width: 26rem)";
  const body = (
    <>
      <Flex
        gridRow="1 / 4"
        flexShrink={0}
        align="center"
        justify="center"
        boxSize={{ base: "8", sm: "10" }}
        borderRadius="lg"
        bg={tagTint(color)}
        color={tagColorToken(color)}
      >
        <Icon boxSize="5" aria-hidden>
          {icon}
        </Icon>
      </Flex>
      <Stack
        gap="0.5"
        flex="1"
        minW={0}
        css={!to ? { [compact]: { display: "contents" } } : undefined}
      >
        {context && (
          <Text
            textStyle="caption"
            color="text.secondary"
            lineClamp={{ base: 2, sm: 1 }}
            overflowWrap="anywhere"
            minW="0"
            gridColumn="2"
            gridRow="1"
            title={context}
          >
            {context}
          </Text>
        )}
        <Text
          textStyle="body"
          fontWeight="semibold"
          gridColumn="2 / -1"
          gridRow="2"
          {...(to
            ? { truncate: true }
            : { lineClamp: 2, overflowWrap: "anywhere" as const })}
          title={title}
        >
          {title}
        </Text>
        <Flex
          align="center"
          gap="1"
          color="text.muted"
          textStyle="caption"
          gridColumn="2 / -1"
          gridRow="3"
          minW={0}
        >
          <Icon boxSize="3" flexShrink={0} aria-hidden>
            <FiClock />
          </Icon>
          <Text
            lineClamp={to ? { base: 3, sm: 1 } : 2}
            overflowWrap="anywhere"
            title={detail}
          >
            {detail}
          </Text>
        </Flex>
      </Stack>
      <Stack
        align="end"
        gap="1"
        maxW={to ? "40%" : undefined}
        gridColumn="3"
        gridRow="1"
      >
        {children}
      </Stack>
      {to && (
        <Icon
          boxSize="4"
          color="text.muted"
          display={{ base: "none", sm: "block" }}
          aria-hidden
        >
          <FiChevronRight />
        </Icon>
      )}
    </>
  );
  return (
    <Box as="li" containerType={to ? undefined : "inline-size"}>
      <Flex
        asChild={!!to}
        css={
          !to
            ? {
                [compact]: {
                  display: "grid",
                  gridTemplateColumns: "auto minmax(0, 1fr) auto",
                  rowGap: "1",
                },
              }
            : undefined
        }
        align="center"
        gap={{ base: "2", sm: "3" }}
        p="3"
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="lg"
        color="inherit"
        textDecoration="none"
        transition="background-color 150ms"
        _hover={
          to
            ? {
                bg: "bg.hover",
                borderColor: "border.brand",
                textDecoration: "none",
              }
            : undefined
        }
        _focusVisible={{
          outline: "2px solid",
          outlineColor: "border.brand",
          outlineOffset: "-2px",
        }}
        data-cy={name}
      >
        {to ? <RouterLink to={to}>{body}</RouterLink> : body}
      </Flex>
    </Box>
  );
}
