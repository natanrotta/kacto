import { Box, Flex, Text } from "@chakra-ui/react";

import { FiMessageCircle } from "@/design-system/foundations/icons";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { Panel } from "@/design-system/layout/Panel";
import { PanelLink } from "@/modules/home/components/PanelLink";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { useMessageChartController } from "@/modules/home/hooks/useMessageChartController";
import type { Messages } from "@/modules/home/hooks/useMessageChartController";

export function MessageChart(props: { days: string[]; messages: Messages }) {
  const {
    t,
    unit,
    messages,
    days,
    navigate,
    selected,
    select,
    focusDay,
    axis,
    number,
    labels,
    shortDate,
    intervals,
    received,
    sent,
    step,
    total,
    day,
    sparse,
    labelStep,
  } = useMessageChartController(props);

  return (
    <Panel
      title={unit === "daily" ? t("messages") : t(unit)}
      actions={<PanelLink to={ROUTE_PATHS.inbox} label={t("inbox")} />}
    >
      {!total ? (
        <EmptyState
          size="xs"
          icon={FiMessageCircle}
          title={t("noMessages")}
          description={t("noMessagesHint")}
          actionLabel={t("inbox")}
          onAction={() => navigate(ROUTE_PATHS.inbox)}
        />
      ) : (
        <>
          <Flex
            px="5"
            pt="5"
            align="baseline"
            columnGap="5"
            rowGap="2"
            wrap="wrap"
            fontVariantNumeric="tabular-nums"
          >
            <Text
              fontSize="2xl"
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
            mt="6"
            ml="12"
            mr="4"
            mb="12"
            minH="140px"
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
              aria-label={t(unit)}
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
                  aria-label={t("day", { date: intervals[i], received, sent })}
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
                  {(!sparse ||
                    (i % labelStep === Math.floor(labelStep / 2) &&
                      i < days.length - Math.floor(labelStep / 3))) && (
                    <Text
                      position="absolute"
                      top="100%"
                      pt="2"
                      whiteSpace="nowrap"
                    >
                      <Box as="span" hideBelow="2xl">
                        {labels[i]}
                      </Box>
                      <Box
                        as="span"
                        display={{ base: "none", sm: "inline", "2xl": "none" }}
                      >
                        {unit === "monthly"
                          ? labels[i]
                          : shortDate.format(new Date(days[i]))}
                      </Box>
                      <Box as="span" hideFrom="sm">
                        {unit === "monthly" ? labels[i] : days[i].slice(-2)}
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
                  {intervals[selected]}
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
