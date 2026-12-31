import { Flex, Icon, Text } from "@chakra-ui/react";
import type { ChatMessageDTO } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";
import {
  FiUser,
  FiLayers,
  FiFlag,
  FiBriefcase,
} from "@/design-system/foundations/icons";
import { ChatDaySeparator } from "@/entities/chat/ChatDaySeparator";
import { formatTime } from "@/shared/utils/date/date";
import { dayLabel } from "../utils/chatDates";

const icons = {
  assignee: FiUser,
  sector: FiLayers,
  service: FiFlag,
  stage: FiBriefcase,
  status: FiFlag,
};

export function ChatHistoryLine({
  message,
  startsDay,
  today,
}: {
  message: ChatMessageDTO;
  startsDay: boolean;
  today: Date;
}) {
  const { t } = useTranslation(["conversations", "contacts"]);
  const event = message.content?.event;
  if (!event) return null;
  const Mark = icons[event.kind];
  const label = t(`historyLine.${event.kind}`);
  const describe = () => {
    if (event.kind === "service")
      return {
        title: label,
        from: t("service." + event.from),
        to: t("service." + event.to),
      };
    if (event.kind === "status")
      return {
        title: `${label} · ${event.pipeline}`,
        from: t(`contacts:deals.status.${event.from}`),
        to: t(`contacts:deals.status.${event.to}`),
      };
    if (event.kind === "stage") {
      const same = event.fromPipeline === event.toPipeline;
      return {
        title: same
          ? `${label} · ${event.toPipeline}`
          : t("historyLine.origin"),
        from: same ? event.from : `${event.fromPipeline} › ${event.from}`,
        to: same ? event.to : `${event.toPipeline} › ${event.to}`,
      };
    }
    const empty =
      event.kind === "sector" ? t("sector.none") : t("historyLine.nobody");
    return { title: label, from: event.from ?? empty, to: event.to ?? empty };
  };
  const { title, from, to } = describe();
  return (
    <>
      {startsDay && (
        <ChatDaySeparator label={dayLabel(message.sentAt, t, today)} />
      )}
      <Flex justify="center" px="4" py="2" data-cy="chat-history">
        <Flex
          align="center"
          gap="2"
          maxW="full"
          bg="bg.muted"
          borderRadius="lg"
          px="3"
          py="1.5"
          color="text.secondary"
          textStyle="caption"
        >
          <Icon boxSize="3.5" flexShrink={0} aria-hidden>
            <Mark />
          </Icon>
          <Text textAlign="center" overflowWrap="anywhere">
            <Text as="span" fontWeight="medium">
              {title}
            </Text>
            {" · "}
            {from} →{" "}
            <Text as="span" fontWeight="medium" color="text.primary">
              {to}
            </Text>
          </Text>
          <Text as="span" flexShrink={0} color="text.muted">
            {formatTime(message.sentAt)}
          </Text>
        </Flex>
      </Flex>
    </>
  );
}
