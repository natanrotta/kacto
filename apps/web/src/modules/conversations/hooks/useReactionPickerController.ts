import { useRef, useState, type KeyboardEvent } from "react";

import { sameEmoji } from "@/entities/chat/sameEmoji";

export interface ReactionPickerProps {
  /** The reactions offered, in order. */
  options: readonly string[];
  /** Ours now; `null` for none. */
  selected: string | null;
  /** The one picked: the caller adds it, changes to it or, when it is the
   *  one already chosen, takes it back. */
  onPick: (emoji: string) => void;
  /** The name of the row ("Reações"). */
  label: string;
}
export function useReactionPickerController({
  options,
  selected,
  onPick,
  label,
}: ReactionPickerProps) {
  const selectedIndex =
    selected === null
      ? -1
      : options.findIndex((emoji) => sameEmoji(emoji, selected));
  const [active, setActive] = useState(Math.max(0, selectedIndex));
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = options.length - 1;
    const step: Record<string, number> = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in step)) return;
    event.preventDefault();
    const next = step[event.key];
    setActive(next);
    buttons.current[next]?.focus();
  };
  return {
    options,
    onPick,
    label,
    selectedIndex,
    active,
    setActive,
    buttons,
    handleKeyDown,
  };
}
