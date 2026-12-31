import { useState } from "react";
import type { ChatMessageDTO } from "@kacto/shared-types";
import { useChatNoteMutation } from "../application/mutations/useChatNoteMutation";

export function useChatNoteEditor(note: ChatMessageDTO, close: () => void) {
  const [body, setBody] = useState(note.content?.text ?? "");
  const [confirm, setConfirm] = useState(false);
  const mutation = useChatNoteMutation(note.chatId);
  const save = () =>
    mutation.mutate({ id: note.id, body: body.trim() }, { onSuccess: close });
  const remove = () =>
    mutation.mutate({ removeId: note.id }, { onSuccess: close });
  return {
    body,
    setBody,
    confirm,
    setConfirm,
    save,
    remove,
    isPending: mutation.isPending,
  };
}
