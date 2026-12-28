import { useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import { ErrorCodes } from "@pingo/shared-types";
import { AppError } from "@/core/errors/AppError";

import { useNotify } from "@/shared/hooks/useNotify";
import { newIdempotencyKey } from "@/core/http/idempotencyKey";
import {
  commentBudget,
  messageBudget,
  useReplyInteractionMutation,
  type InstagramInteraction,
  type ReplyKind,
} from "@/modules/instagram";

export interface InteractionReplyAsk {
  interaction: InstagramInteraction;
  kind: ReplyKind;
}

export interface InteractionReplyDialogProps {
  /** The comment or mention being answered, and how; `null`: closed. */
  ask: InteractionReplyAsk | null;
  onClose: () => void;
}
export function useInteractionReplyDialogController({
  ask,
  onClose,
}: InteractionReplyDialogProps) {
  const { t } = useTranslation("instagram");
  const { t: tc } = useTranslation("conversations");
  const { showSuccess } = useNotify();
  const reply = useReplyInteractionMutation();

  // The dialog stays mounted and only opens: one mounted already open, while
  // the menu that asked for it is still closing, takes the focus going back
  // to the menu for a click outside and closes at once. The last ask stays
  // drawn while it closes; every new one starts a fresh draft.
  const [view, setView] = useState<{
    ask: InteractionReplyAsk;
    seq: number;
  } | null>(null);
  if (ask && ask !== view?.ask) {
    setView({ ask, seq: (view?.seq ?? 0) + 1 });
  }
  const seq = view?.seq ?? 0;
  const [draft, setDraft] = useState({ seq: 0, text: "" });
  const text = draft.seq === seq ? draft.text : "";
  const setText = (value: string) => setDraft({ seq, text: value });

  const kind = view?.ask.kind ?? "PUBLIC";
  const isPublic = kind === "PUBLIC";
  const budget = isPublic ? commentBudget(text) : messageBudget(text);
  const canSend =
    ask !== null && text.trim() !== "" && !budget.isOver && !reply.isPending;

  // One key per answer: sending the same text again posts it once. Another
  // text takes a new one, and so does a refusal of Meta, final for its key.
  const lastTry = useRef<{ key: string; seq: number; text: string } | null>(
    null,
  );
  const keyFor = (value: string) => {
    if (lastTry.current?.seq !== seq || lastTry.current.text !== value) {
      lastTry.current = { key: newIdempotencyKey(), seq, text: value };
    }
    return lastTry.current.key;
  };

  const send = async () => {
    if (!canSend || !view) return;
    try {
      await reply.mutateAsync({
        interaction: view.ask.interaction,
        kind,
        text,
        idempotencyKey: keyFor(text),
      });
      showSuccess(t(`replied.${kind}`));
      onClose();
    } catch (error) {
      // The toast says why.
      if (
        error instanceof AppError &&
        (error.code === ErrorCodes.META_REQUEST_FAILED ||
          error.code === ErrorCodes.IDEMPOTENCY_KEY_CONFLICT)
      ) {
        lastTry.current = null;
      }
    }
  };

  const interaction = view?.ask.interaction;
  const author = interaction?.username
    ? `@${interaction.username}`
    : t("unknownUser");
  return {
    ask,
    onClose,
    t,
    tc,
    reply,
    text,
    setText,
    isPublic,
    budget,
    canSend,
    send,
    interaction,
    author,
  };
}
