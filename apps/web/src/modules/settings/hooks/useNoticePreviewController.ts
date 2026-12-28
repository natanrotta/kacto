import { useMemo, useState } from "react";

import { AI_NOTICE_TYPES } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";

import { useDebounce } from "@/shared/hooks/useDebounce";

import {
  useAiNoticePreviewQuery,
  type AiNoticeType,
} from "@/modules/ai-actions";

/** Typing asks for a preview only once it pauses. */
const PREVIEW_DEBOUNCE_MS = 400;

export interface NoticePreviewProps {
  /** What is on the form, saved or not. */
  draft: { body: string; yesWord: string; noWord: string };
  /** The approval message has what it needs to be sent. */
  isSendable: boolean;
  /** The notifier's number, when it is connected. */
  senderNumber: string | null;
}
export function useNoticePreviewController({
  draft,
  isSendable,
  senderNumber,
}: NoticePreviewProps) {
  const { t } = useTranslation("settings");
  const [type, setType] = useState<AiNoticeType>("approval");
  const [reply, setReply] = useState<"approve" | "decline">("approve");
  // One moment for the whole life of the preview.
  const [sentAt] = useState(() => new Date().toISOString());
  const typed = useDebounce(draft, PREVIEW_DEBOUNCE_MS);
  const replyWord = reply === "approve" ? typed.yesWord : typed.noWord;
  const isApproval = type === "approval";

  const input = useMemo(
    () =>
      isApproval
        ? {
            type,
            body: typed.body,
            yesWord: typed.yesWord,
            noWord: typed.noWord,
          }
        : { type },
    [isApproval, type, typed],
  );
  const canAsk = !isApproval || isSendable;
  const preview = useAiNoticePreviewQuery(input, canAsk);

  const options = useMemo(
    () =>
      AI_NOTICE_TYPES.map((value) => ({
        value,
        label: t(`approvals.preview.types.${value}`),
      })),
    [t],
  );
  return {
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
  };
}
