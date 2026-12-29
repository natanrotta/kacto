import { useMemo } from "react";

import { useTranslation } from "react-i18next";

import { useSandboxRecipientsQuery } from "@/modules/messaging/application/queries/useSandboxRecipients";

export interface ChatRecipientFieldProps {
  deviceId: string;
  value: string;
  onChange: (chatId: string) => void;
  error?: string;
}
export function useChatRecipientFieldController({
  deviceId,
  value,
  onChange,
  error,
}: ChatRecipientFieldProps) {
  const { t } = useTranslation("sandbox");
  const {
    data = [],
    isLoading,
    isError,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
  } = useSandboxRecipientsQuery(deviceId);
  const options = useMemo(
    () =>
      data.map((chat) => ({
        value: chat.id,
        label:
          [chat.name, chat.username && `@${chat.username}`]
            .filter(Boolean)
            .join(" · ") || chat.id,
      })),
    [data],
  );
  const placeholder = isError
    ? t("recipient.chatError")
    : isLoading
      ? t("recipient.chatLoading")
      : options.length === 0
        ? t("recipient.chatEmpty")
        : t("recipient.chatPlaceholder");
  return {
    value,
    onChange,
    error,
    t,
    options,
    placeholder,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
  };
}
