import { useState } from "react";
import { Box, Flex, Text, IconButton } from "@chakra-ui/react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { HomeOverviewDTO } from "@pingo/shared-types";
import { FiArrowUpRight, FiMessageCircle } from "@/shared/components/icons";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { useArrowKeyFocus } from "@/shared/hooks/useArrowKeyFocus";
import { Panel } from "@/shared/components/ui/Panel";
import { EmptyState } from "@/shared/components/ui/EmptyState";

type Messages = NonNullable<HomeOverviewDTO["messages"]>;

function axisStep(max: number) {
  const scale = 10 ** Math.floor(Math.log10(max / 4));
  return Math.max(1, Math.ceil(max / 4 / scale) * scale);
}

export function MessageChart({
  days,
  messages,
}: {
  days: string[];
  messages: Messages;
}) {
  const { t, i18n } = useTranslation("home");
  const navigate = useNavigate();
  const [selected, select] = useState<number | null>(null);
  const focusDay = useArrowKeyFocus("horizontal", '[role="img"]');
  const axis = new Intl.NumberFormat(i18n.language, {
    notation: "compact",
    maximumFractionDigits: 1,
  });
  const number = new Intl.NumberFormat(i18n.language);
  const date = new Intl.DateTimeFormat(i18n.language, {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
  const labels = days.map((day) => date.format(new Date(day)));
  const shortDate = new Intl.DateTimeFormat(i18n.language, {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });
  const received = messages.reduce((sum, d) => sum + d.received, 0);
  const sent = messages.reduce((sum, d) => sum + d.sent, 0);
  const step = axisStep(
    Math.max(1, ...messages.map((d) => d.sent + d.received)),
  );
  const total = received + sent;
  const day = selected === null ? undefined : messages[selected];
  const sparse = days.length > 7;
  return (
    <Panel p={{ base: 4, md: 6 }} gap="4">
      <Flex align="center" justify="space-between">
        <Text as="h2" fontSize="md" fontWeight="semibold" color="text.primary">
          {t("messages")}
        </Text>
        <IconButton variant="ghost" size="xs" aria-label={t("inbox")} asChild>
          <Link to={ROUTE_PATHS.inbox}>
            <FiArrowUpRight />
          </Link>
        </IconButton>
      </Flex>
      {!total ? (
        <EmptyState
          size="sm"
          icon={FiMessageCircle}
          title={t("noMessages")}
          description={t("noMessagesHint")}
          actionLabel={t("inbox")}
          onAction={() => navigate(ROUTE_PATHS.inbox)}
        />
      ) : (
        <>
          <Flex
            align="baseline"
            columnGap="5"
            rowGap="2"
            wrap="wrap"
            fontVariantNumeric="tabular-nums"
          >
            <Text
              fontSize="4xl"
              lineHeight="1.1"
              fontWeight="semibold"
              letterSpacing="tight"
              color="text.primary"
            >
              {number.format(total)}
            </Text>
            <Flex gap="4" wrap="wrap" color="text.secondary" fontSize="sm">
              <Flex gap="1.5" align="center">
                <Box boxSize="2.5" borderRadius="sm" bg="bg.brand.solid" />
                {t("received")} {number.format(received)}
              </Flex>
              <Flex gap="1.5" align="center">
                <Box
                  boxSize="2.5"
                  borderRadius="sm"
                  bg="bg.brand.from"
                  opacity=".65"
                  _dark={{ bg: "text.brand", opacity: 1 }}
                />
                {t("sent")} {number.format(sent)}
              </Flex>
            </Flex>
          </Flex>
          <Box
            position="relative"
            mt="5"
            ml="10"
            mb="7"
            minH="180px"
            flex={1}
            fontSize="xs"
            color="text.muted"
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <Box
                key={i}
                position="absolute"
                bottom={i * 25 + "%"}
                w="full"
                borderTopWidth="1px"
                borderStyle={i ? "dashed" : "solid"}
                borderColor="border.subtle"
              >
                <Text
                  position="absolute"
                  right="100%"
                  transform="translateY(-50%)"
                  pr="2"
                >
                  {axis.format(i * step)}
                </Text>
              </Box>
            ))}
            <Flex
              h="full"
              position="absolute"
              inset={0}
              onMouseLeave={() => select(null)}
              role="group"
              aria-label={t("daily")}
              onKeyDown={focusDay}
            >
              {messages.map(({ received, sent }, i) => (
                <Flex
                  key={days[i]}
                  flex={1}
                  minW={0}
                  h="full"
                  position="relative"
                  direction="column"
                  justify="end"
                  align="center"
                  role="img"
                  tabIndex={i === 0 ? 0 : -1}
                  aria-label={t("day", { date: labels[i], received, sent })}
                  onMouseEnter={() => select(i)}
                  onFocus={() => select(i)}
                  onBlur={() => select(null)}
                  onPointerDown={() => select(i)}
                  borderRadius="md"
                  _focusVisible={{
                    outline: "2px solid",
                    outlineColor: "border.focus",
                  }}
                  opacity={day && selected !== i ? 0.55 : 1}
                >
                  <Flex
                    direction="column"
                    w={sparse ? "72%" : "54%"}
                    maxW="48px"
                    overflow="hidden"
                    borderTopRadius={sparse ? "sm" : "md"}
                    h={`${((sent + received) * 25) / step}%`}
                  >
                    <Box
                      flex={sent}
                      bg="bg.brand.from"
                      opacity=".65"
                      _dark={{ bg: "text.brand", opacity: 1 }}
                    />
                    <Box flex={received} bg="bg.brand.solid" />
                  </Flex>
                  {(!sparse || i % 5 === 2) && (
                    <Text
                      position="absolute"
                      top="100%"
                      pt="2"
                      whiteSpace="nowrap"
                    >
                      <Box as="span" hideBelow="xl">
                        {labels[i]}
                      </Box>
                      <Box
                        as="span"
                        display={{ base: "none", sm: "inline", xl: "none" }}
                      >
                        {shortDate.format(new Date(days[i]))}
                      </Box>
                      <Box as="span" hideFrom="sm">
                        {days[i].slice(-2)}
                      </Box>
                    </Text>
                  )}
                </Flex>
              ))}
            </Flex>
            {day && selected !== null && (
              <Box
                position="absolute"
                pointerEvents="none"
                top="-5"
                left={`clamp(65px, ${((selected + 0.5) * 100) / days.length}%, 100% - 65px)`}
                transform="translateX(-50%)"
                p="2.5"
                borderRadius="lg"
                bg="bg.surface"
                borderWidth="1px"
                borderColor="border.default"
                boxShadow="shadow.card"
                color="text.primary"
                minW="130px"
                aria-hidden
              >
                <Text fontWeight="semibold" mb="1">
                  {labels[selected]}
                </Text>
                <Flex justify="space-between" gap="2">
                  {t("received")}
                  <strong>{number.format(day.received)}</strong>
                </Flex>
                <Flex justify="space-between" gap="2">
                  {t("sent")}
                  <strong>{number.format(day.sent)}</strong>
                </Flex>
              </Box>
            )}
          </Box>
        </>
      )}
    </Panel>
  );
}
