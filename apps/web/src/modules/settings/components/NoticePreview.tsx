import { refreshFeedback } from "@/design-system/motion";
import { Flex, Skeleton, Stack, Text } from "@chakra-ui/react";

import { ChatBubble } from "@/entities/chat/ChatBubble";
import type { BubbleMessage } from "@/entities/chat/bubbleKind";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { Notice } from "@/design-system/feedback/Notice";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";

import { formatFullPhone } from "@/shared/utils/phone/phone";

import { useNoticePreviewController } from "@/modules/settings/hooks/useNoticePreviewController";
import type { NoticePreviewProps } from "@/modules/settings/hooks/useNoticePreviewController";

const bubbleOf = (
  text: string,
  fromMe: boolean,
  sentAt: string,
): BubbleMessage => ({
  type: "text",
  content: { text },
  fromMe,
  status: null,
  sentAt,
  editedAt: null,
  deletedAt: null,
  deletedScope: null,
  reactions: [],
  error: null,
  senderName: null,
});

/**
 * Prévia: a notice as the phone shows it, written by the API from an example
 * request. The approval uses the text and the words on the form; a handoff
 * and a failure are Kacto CRM's own and only take the type.
 */
export function NoticePreview(props: NoticePreviewProps) {
  const {
    senderNumber,
    t,
    type,
    setType,
    reply,
    setReply,
    sentAt,
    replyWord,
    isApproval,
    canAsk,
    preview,
    options,
  } = useNoticePreviewController(props);

  return (
    <Stack gap="2" minW="0">
      <Flex align="center" gap="2" wrap="wrap">
        <Text textStyle="label" color="text.primary" flex="1">
          {t("approvals.preview.title")}
        </Text>
        <SegmentedControl
          ariaLabel={t("approvals.preview.typeLabel")}
          value={type}
          onChange={setType}
          options={options}
        />
      </Flex>
      <Flex
        direction="column"
        minH="300px"
        bg="chat.bg"
        borderRadius="xl"
        borderWidth="1px"
        borderColor="border.subtle"
        overflow="hidden"
        role="region"
        aria-label={t("approvals.preview.label")}
        data-cy="approvals-preview"
      >
        <Flex
          align="center"
          gap="2.5"
          bg="bg.surface"
          minH="52px"
          px="4"
          py="2"
          borderBottomWidth="1px"
          borderColor="border.subtle"
        >
          <DeviceTypeIcon type="WHATSAPP" boxSize={6} />
          <Flex direction="column" flex="1" minW={0} lineHeight="1.25">
            <Text fontSize="sm" fontWeight="600" color="chat.text" truncate>
              {t("approvals.preview.sender")}
            </Text>
            {senderNumber ? (
              <Text fontSize="xs" color="chat.meta" textStyle="numeric">
                {formatFullPhone(senderNumber)}
              </Text>
            ) : null}
          </Flex>
        </Flex>
        <Flex
          direction="column"
          flex="1"
          p={{ base: 3, md: 4 }}
          backgroundImage="radial-gradient({colors.border.subtle} 1px, transparent 1px)"
          backgroundSize="14px 14px"
        >
          {!canAsk ? (
            <Text fontSize="xs" color="chat.meta" textAlign="center" py="6">
              {t("approvals.preview.incomplete")}
            </Text>
          ) : preview.isError ? (
            <Notice tone="error" title={t("approvals.preview.error")}>
              {preview.error instanceof Error ? preview.error.message : null}
            </Notice>
          ) : preview.data ? (
            <Stack gap="3" {...refreshFeedback(preview.isPlaceholderData)}>
              <ChatBubble
                message={bubbleOf(preview.data.text, false, sentAt)}
                compact
                channel="WHATSAPP"
                isFirst
              />
              {isApproval && replyWord ? (
                <ChatBubble
                  message={bubbleOf(replyWord, true, sentAt)}
                  compact
                  channel="WHATSAPP"
                  isFirst
                />
              ) : null}
            </Stack>
          ) : (
            <Stack gap="2" aria-hidden data-cy="approvals-preview-skeleton">
              <Skeleton h="4" w="70%" />
              <Skeleton h="4" w="55%" />
              <Skeleton h="16" w="80%" />
            </Stack>
          )}
        </Flex>
        {isApproval && canAsk && preview.data ? (
          <Stack
            bg="bg.surface"
            borderTopWidth="1px"
            borderColor="border.subtle"
            p="3"
            gap="2"
          >
            <Flex align="center" wrap="wrap" justify="space-between" gap="2">
              <Text textStyle="label">{t("approvals.preview.simulate")}</Text>
              <SegmentedControl<"approve" | "decline">
                ariaLabel={t("approvals.preview.simulate")}
                value={reply}
                onChange={setReply}
                options={[
                  { value: "approve", label: t("approvals.preview.approve") },
                  { value: "decline", label: t("approvals.preview.decline") },
                ]}
              />
            </Flex>
            <Text fontSize="xs" color="text.muted" aria-live="polite">
              {replyWord &&
                t(
                  reply === "approve"
                    ? "approvals.preview.replyNote"
                    : "approvals.preview.declineNote",
                )}
            </Text>
          </Stack>
        ) : null}
      </Flex>
    </Stack>
  );
}
