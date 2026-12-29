import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";

import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { useFeature } from "@/core/access/FeatureContext";
import { useDebounce } from "@/shared/hooks/useDebounce";
import {
  contactSearchFilter,
  useContactsInfiniteQuery,
} from "@/modules/contacts";
import { AppError } from "@/core/errors/AppError";
import { useNotify } from "@/shared/hooks/useNotify";
import { toInternationalDigits } from "@/shared/utils/phone/phone";
import type { Device } from "@/modules/devices";
import { useRecentRecipients } from "@/modules/messaging";
import { startsChats } from "@/modules/conversations/utils/startsChats";
import { useStartChatMutation } from "@/modules/conversations/application/mutations/useConversationsMutations";
import type { Chat } from "@/modules/conversations/domain/entities/Conversation";

/** E.164: a non-zero first digit, 8 to 15 in all (as the API checks). */
const E164_DIGITS = /^[1-9]\d{7,14}$/;

export interface NewChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  devices: readonly Device[];
  /** The chat is open from here: the inbox shows it. */
  onStarted: (chat: Chat) => void;
}
export function useNewChatModalController({
  isOpen,
  onClose,
  devices,
  onStarted,
}: NewChatModalProps) {
  const { t } = useTranslation("conversations");
  const { showError } = useNotify();
  const eligible = useMemo(() => devices.filter(startsChats), [devices]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const deviceId =
    eligible.find(({ id }) => id === chosenId)?.id ?? eligible[0]?.id ?? "";
  const device = eligible.find(({ id }) => id === deviceId);
  const [phone, updatePhone] = useState("");
  const [error, setError] = useState<string | undefined>();
  const { recents, addRecipient, removeRecipient } = useRecentRecipients();
  const start = useStartChatMutation();
  const started = useRef(false);

  const canPickContact = useFeature("CONTACTS");
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<{
    id: string;
    label: string;
    phone: string;
  } | null>(null);
  const term = useDebounce(search.trim(), 300);
  const contacts = useContactsInfiniteQuery(
    contactSearchFilter(term),
    canPickContact && isOpen && picking,
    INFINITE_PAGE_SIZE,
  );
  const searching =
    term !== search.trim() || contacts.isPlaceholderData || contacts.isLoading;
  const options = searching
    ? []
    : (contacts.data?.pages.flatMap((page) =>
        page.contacts.flatMap((contact) => {
          if (!contact.phone?.e164) return [];
          const number = "+" + contact.phone.e164.replace(/[^0-9]/g, "");
          return [
            { id: contact.id, label: contact.name || number, phone: number },
          ];
        }),
      ) ?? []);
  // Only a phone literal may start an unsaved conversation, never digits from an email.
  const typed = toInternationalDigits(term);
  if (
    !searching &&
    /^\+?[0-9 ().-]+$/.test(term) &&
    E164_DIGITS.test(typed) &&
    !options.some((option) => option.phone === "+" + typed)
  ) {
    options.push({
      id: "number",
      label: t("newChat.useNumber"),
      phone: "+" + typed,
    });
  }
  const setPhone = (value: string) => {
    setSelected(null);
    setError(undefined);
    updatePhone(value);
  };
  const pickContact = (option: (typeof options)[number]) => {
    setSelected(option);
    setError(undefined);
    updatePhone(option.phone);
  };

  const digits = toInternationalDigits(phone);
  const isValid = E164_DIGITS.test(digits);

  const close = useCallback(() => {
    setSelected(null);
    setPicking(false);
    setSearch("");
    updatePhone("");
    setError(undefined);
    onClose();
  }, [onClose]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!device || start.isPending) return;
    if (!isValid) {
      setError(t("newChat.invalidPhone"));
      return;
    }
    start.mutate(
      { deviceId: device.id, phone: digits },
      {
        onSuccess: (chat) => {
          addRecipient(phone);
          started.current = true;
          onStarted(chat);
          close();
        },
        // What the API says about this number (not on WhatsApp, a device
        // gone) belongs under the field; anything else is a toast.
        onError: (failure) =>
          failure instanceof AppError &&
          failure.statusCode < 500 &&
          failure.statusCode !== 429
            ? setError(failure.message)
            : showError(failure),
      },
    );
  };
  return {
    isOpen,
    t,
    eligible,
    setChosenId,
    deviceId,
    device,
    phone,
    setPhone,
    canPickContact,
    setPicking,
    selected,
    search,
    setSearch,
    contacts,
    options,
    pickContact,
    searching,
    error,
    setError,
    recents,
    removeRecipient,
    start,
    started,
    digits,
    isValid,
    close,
    submit,
  };
}
