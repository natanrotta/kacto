import { ScheduleEvent } from "@/entities/calendar/ScheduleEvent";
import type { ReactNode } from "react";
import { PAGE_GUTTER_X } from "@/shared/constants/layout";
import { chakra, Flex, Icon, IconButton } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { useFeature } from "@/core/access/FeatureContext";
import { FiArrowLeft, FiArrowUpRight } from "@/design-system/foundations/icons";
import { ChatAvatar } from "@/entities/chat/ChatAvatar";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import type { Device } from "@/modules/devices";
import { ChatSectorMenu } from "./ChatSectorMenu";
import { ChatAssigneeMenu } from "@/modules/conversations/components/ChatAssigneeMenu";
import { WindowIndicator } from "@/modules/conversations/components/WindowIndicator";
import type { MessagingWindow } from "@/modules/conversations/hooks/useMessagingWindow";
import { chatTitle } from "@/modules/conversations/utils/chatTitle";
import type { Chat } from "@/modules/conversations/domain/entities/Conversation";

interface ConversationHeaderProps {
  chat: Chat;
  device: Pick<Device, "name" | "type">;
  /** `null`: the chat has no window to show (a QR code number, or an
   *  Instagram chat with only comments and mentions). */
  messagingWindow: MessagingWindow | null;
  isDetailsOpen: boolean;
  dealMenu?: ReactNode;
  onToggleDetails: () => void;
  /** Phones show one panel at a time. */
  onBack: () => void;
}

/**
 * The top of a conversation (`.hdr`): who it is with, from which device, the
 * chat's assignee (and the menu that hands it over), the 24 h window when
 * the channel has one, and the chat's contact (a modal: the contact, its
 * deals and the conversation). The name opens the contact too.
 */
export function ConversationHeader({
  chat,
  device,
  messagingWindow,
  isDetailsOpen,
  dealMenu,
  onToggleDetails,
  onBack,
}: ConversationHeaderProps) {
  const { t } = useTranslation("conversations");
  const { t: tc } = useTranslation("common");
  const canViewContact = useFeature("CONTACTS");
  const title = chatTitle(chat, t);
  const channel = tc(`deviceType.${chat.type}`);

  return (
    <Flex
      as="header"
      align="center"
      gap="11px"
      minH="64px"
      wrap={{ base: "wrap", md: "nowrap" }}
      rowGap="2"
      pb={{ base: "2", md: "0" }}
      flexShrink={0}
      px={PAGE_GUTTER_X}
      pt="1"
      borderBottomWidth="1px"
      borderColor="border.subtle"
      bg="bg.panel"
    >
      <IconButton
        display={{ base: "inline-flex", lg: "none" }}
        variant={"quiet" as "ghost"}
        size="sm"
        aria-label={tc("actions.back")}
        onClick={onBack}
      >
        <Icon>
          <FiArrowLeft />
        </Icon>
      </IconButton>
      <ChatAvatar
        size="sm"
        name={chat.isGroup ? null : chat.name}
        src={chat.avatarUrl}
        avatarRef={chat.avatarRef}
        groupSeed={chat.id}
        isGroup={chat.isGroup}
      />
      {/* The heading holds the button: a button may not hold a heading. */}
      <chakra.h2
        className="group"
        alignItems="center"
        gap="1"
        display="flex"
        minW={0}
        flex="1"
      >
        <chakra.button
          type="button"
          onClick={onToggleDetails}
          aria-expanded={isDetailsOpen}
          data-cy="chat-details-open"
          display="flex"
          flexDirection="column"
          alignItems="flex-start"
          minW={0}
          lineHeight="1.25"
          textAlign="start"
          borderRadius="sm"
          _focusVisible={{
            outline: "2px solid",
            outlineColor: "border.focus",
            outlineOffset: "2px",
          }}
        >
          <chakra.span
            fontSize="md"
            fontWeight="600"
            color="text.primary"
            truncate
            maxW="full"
          >
            {title}
          </chakra.span>
          <chakra.span
            display="flex"
            alignItems="center"
            gap="5px"
            fontSize="xs"
            color="text.muted"
            minW={0}
            maxW="full"
          >
            <DeviceTypeIcon type={device.type} boxSize={3} />
            <chakra.span srOnly>{`${channel}, ${t("device")}: `}</chakra.span>
            <chakra.span truncate>{device.name}</chakra.span>
          </chakra.span>
        </chakra.button>
        {canViewContact && chat.contactId && !chat.isGroup && (
          <IconButton
            asChild
            size="xs"
            variant="ghost"
            color="text.muted"
            opacity={0}
            _groupHover={{ opacity: 1 }}
            _focusVisible={{ opacity: 1 }}
            css={{ "@media (hover: none)": { opacity: 1 } }}
            aria-label={t("details.openContact")}
            title={t("details.openContact")}
            data-cy="chat-contact-link"
          >
            <Link
              to={
                ROUTE_PATHS.contacts +
                "?contact=" +
                encodeURIComponent(chat.contactId)
              }
            >
              <FiArrowUpRight />
            </Link>
          </IconButton>
        )}
      </chakra.h2>
      <Flex
        order={{ base: 1, md: 0 }}
        w={{ base: "full", md: "auto" }}
        minW={0}
        maxW={{ md: "68%" }}
        justify={{ base: "space-between", md: "flex-end" }}
        gap={{ base: "1.5", lg: "2.5" }}
      >
        {canViewContact && chat.contactId && !chat.isGroup && (
          <ScheduleEvent contactId={chat.contactId} assignee={chat.assignee} />
        )}
        {dealMenu}
        <ChatSectorMenu key={chat.id} chat={chat} />
        <ChatAssigneeMenu chat={chat} />
      </Flex>
      {messagingWindow ? <WindowIndicator window={messagingWindow} /> : null}
    </Flex>
  );
}
