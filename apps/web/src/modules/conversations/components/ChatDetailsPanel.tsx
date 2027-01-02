import { useFeature } from "@/core/access/FeatureContext";
import type { ComponentType } from "react";
import { Button, chakra, Flex, Icon, Stack } from "@chakra-ui/react";

import {
  FiChevronRight,
  FiCopy,
  FiFlask,
  FiSmartphone,
  FiTrash2,
} from "@/design-system/foundations/icons";
import { ChatAvatar } from "@/entities/chat/ChatAvatar";

import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { chatTitle } from "@/modules/conversations/utils/chatTitle";

import { useChatDetailsPanelController } from "@/modules/conversations/hooks/useChatDetailsPanelController";
import type { ChatDetailsPanelProps } from "@/modules/conversations/hooks/useChatDetailsPanelController";

const devicePath = (id: string) =>
  ROUTE_PATHS.deviceDetail.replace(":id", encodeURIComponent(id));

interface DetailsActionProps {
  icon: ComponentType;
  label: string;
  onClick: () => void;
  /** An action that destroys something, in the error color. */
  isDanger?: boolean;
  dataCy: string;
}

function DetailsAction({
  icon: Glyph,
  label,
  onClick,
  isDanger = false,
  dataCy,
}: DetailsActionProps) {
  return (
    <Button
      type="button"
      size="sm"
      w="full"
      h="12"
      px="4"
      gap="3"
      justifyContent="flex-start"
      variant="ghost"
      borderRadius="0"
      fontWeight="medium"
      color={isDanger ? "status.error.fg" : "text.primary"}
      _hover={{ bg: isDanger ? "status.error.bg" : "bg.canvas" }}
      onClick={onClick}
      data-cy={dataCy}
    >
      <Icon boxSize="3.5" aria-hidden>
        <Glyph />
      </Icon>
      {label}
      {!isDanger && (
        <Icon ms="auto" boxSize="4" color="text.muted" aria-hidden>
          <FiChevronRight />
        </Icon>
      )}
    </Button>
  );
}

/**
 * The "Conversa" tab of the chat's contact: who it is with, the channel, the
 * device, the window and the wait, and where to go from here. The Sandbox
 * opens with no recipient filled in: a number never goes in a URL.
 */
export function ChatDetailsPanel(props: ChatDetailsPanelProps) {
  const canManageDevices = useFeature("DEVICES");
  const {
    chat,
    device,
    onDeleteChat,
    service,
    t,
    navigate,
    contact,
    channel,
    facts,
    handleCopy,
  } = useChatDetailsPanelController(props);

  return (
    <Stack gap="5" data-cy="chat-details">
      <Flex align="center" gap="3" minW={0}>
        <ChatAvatar
          size="md"
          name={chat.isGroup ? null : chat.name}
          src={chat.avatarUrl}
          avatarRef={chat.avatarRef}
          groupSeed={chat.id}
          isGroup={chat.isGroup}
          channel={chat.type}
          channelLabel={channel}
        />
        <Flex direction="column" minW={0} lineHeight="1.35">
          <chakra.span
            fontSize="md"
            fontWeight="600"
            color="text.primary"
            truncate
          >
            {chatTitle(chat, t)}
          </chakra.span>
          {contact ? (
            <chakra.span textStyle="mono" fontSize="xs" color="text.muted">
              {contact}
            </chakra.span>
          ) : null}
        </Flex>
      </Flex>
      <chakra.dl
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="xl"
        bg="bg.surface"
        overflow="hidden"
      >
        {facts.map(({ label, value }, index) => (
          <Flex
            key={label}
            justify="space-between"
            gap="3"
            px="4"
            py="3"
            fontSize="sm"
            borderTopWidth={index === 0 ? 0 : "1px"}
            borderColor="border.subtle"
          >
            <chakra.dt color="text.muted">{label}</chakra.dt>
            <chakra.dd
              textAlign="end"
              fontWeight="500"
              color="text.primary"
              minW={0}
              wordBreak="break-word"
            >
              {value}
            </chakra.dd>
          </Flex>
        ))}
      </chakra.dl>
      <Stack
        gap="0"
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="xl"
        bg="bg.surface"
        overflow="hidden"
        divideY="1px"
        divideColor="border.subtle"
      >
        {canManageDevices && (
          <>
            <DetailsAction
              icon={FiSmartphone}
              label={t("details.openDevice")}
              dataCy="chat-details-device"
              onClick={() => navigate(devicePath(device.id))}
            />
            <DetailsAction
              icon={FiFlask}
              label={t("details.sandbox")}
              dataCy="chat-details-sandbox"
              onClick={() => navigate(`${devicePath(device.id)}?tab=sandbox`)}
            />
          </>
        )}
        {contact ? (
          <DetailsAction
            icon={FiCopy}
            label={t("details.copy")}
            dataCy="chat-details-copy"
            onClick={() => void handleCopy()}
          />
        ) : null}
      </Stack>
      <Button
        variant="outline"
        size="sm"
        loading={service.isPending}
        onClick={() =>
          service.mutate({ id: chat.id, closed: !chat.serviceClosed })
        }
      >
        {t(chat.serviceClosed ? "service.reopen" : "service.close")}
      </Button>
      {onDeleteChat ? (
        <Flex
          borderWidth="1px"
          borderColor="status.error.border"
          borderRadius="xl"
          overflow="hidden"
        >
          <DetailsAction
            icon={FiTrash2}
            label={t("deleteChat.action")}
            dataCy="chat-details-delete"
            isDanger
            onClick={onDeleteChat}
          />
        </Flex>
      ) : null}
    </Stack>
  );
}
