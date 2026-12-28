import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { useTranslation } from "react-i18next";

/** An action of the message's own kind, first in the menu ("Responder em
 *  público" on an Instagram comment). */
export interface MessageMenuItem {
  value: string;
  label: string;
  icon: ComponentType;
  onSelect: () => void;
  disabled?: boolean;
}

export interface MessageActionBarProps {
  /** The reactions offered; none: no reaction button. */
  reactions: readonly string[];
  /** Ours now; `null` for none. */
  myReaction: string | null;
  /** The emoji picked (the caller takes ours back when it is the same). */
  onReact?: (emoji: string) => void;
  onReply?: () => void;
  /** Present only when the message has a text to copy. */
  onCopy?: () => void;
  /** Who it can be deleted for, one menu item each: "Apagar para todos",
   *  "Apagar para mim". */
  deleteScopes?: readonly ("everyone" | "me")[];
  /** Asks to delete it for them; the button the focus goes back to once the
   *  question is answered. */
  onDelete?: (
    scope: "everyone" | "me",
    returnFocusTo: HTMLElement | null,
  ) => void;
  /** Our message: the bar sits at its left and the layers open to the
   *  right edge. */
  fromMe: boolean;
  /** Actions of this kind of message, at the top of the menu. */
  menuItems?: readonly MessageMenuItem[];
}
export function useMessageActionBar({
  reactions,
  myReaction,
  onReact,
  onReply,
  onCopy,
  deleteScopes = [],
  onDelete,
  fromMe,
  menuItems = [],
}: MessageActionBarProps) {
  const { t } = useTranslation("common");
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [active, setActive] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const reactButton = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const pickerTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(pickerTimer.current), []);

  const canReact = reactions.length > 0 && onReact !== undefined;
  const canDelete = deleteScopes.length > 0 && onDelete !== undefined;
  // The stop of Tab stays on a button that is still there when fewer are
  // offered (the window closed).
  const count = Number(canReact) + Number(onReply !== undefined) + 1;
  const current = Math.min(active, count - 1);
  const stop = (index: number) => ({
    "data-bar-button": "",
    tabIndex: index === current ? 0 : -1,
    onFocus: () => setActive(index),
  });

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof Node && !bar.current?.contains(event.target)) {
      return;
    }
    const last = count - 1;
    const step: Record<string, number> = {
      ArrowRight: current === last ? 0 : current + 1,
      ArrowLeft: current === 0 ? last : current - 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in step)) return;
    event.preventDefault();
    const next = step[event.key];
    setActive(next);
    const targets =
      bar.current?.querySelectorAll<HTMLButtonElement>("[data-bar-button]");
    targets?.item(next)?.focus();
  };

  const isOpen = isPickerOpen || isMenuOpen;

  const buttons: { key: string; node: (index: number) => ReactNode }[] = [];
  return {
    reactions,
    myReaction,
    onReact,
    onReply,
    onCopy,
    deleteScopes,
    onDelete,
    fromMe,
    menuItems,
    t,
    isPickerOpen,
    setIsPickerOpen,
    isMenuOpen,
    setIsMenuOpen,
    bar,
    reactButton,
    moreButton,
    picker,
    pickerTimer,
    canReact,
    canDelete,
    stop,
    handleKeyDown,
    isOpen,
    buttons,
  };
}
