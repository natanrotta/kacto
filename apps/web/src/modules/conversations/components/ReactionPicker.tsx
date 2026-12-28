import { chakra } from "@chakra-ui/react";

import { useReactionPickerController } from "@/modules/conversations/hooks/useReactionPickerController";
import type { ReactionPickerProps } from "@/modules/conversations/hooks/useReactionPickerController";

/**
 * The reactions offered on a message (`.rxp`): a row of round emojis, ours
 * pressed. A toolbar: one stop of Tab, the arrows (and Home, End) move, Enter,
 * Space or a click picks. It starts on ours, or on the first.
 */
export function ReactionPicker(props: ReactionPickerProps) {
  const {
    options,
    onPick,
    label,
    selectedIndex,
    active,
    setActive,
    buttons,
    handleKeyDown,
  } = useReactionPickerController(props);

  return (
    <chakra.div
      role="toolbar"
      aria-label={label}
      data-cy="reaction-picker"
      display="flex"
      gap="0.5"
      onKeyDown={handleKeyDown}
    >
      {options.map((emoji, index) => {
        const isOn = index === selectedIndex;
        return (
          <chakra.button
            key={emoji}
            ref={(element: HTMLButtonElement | null) => {
              buttons.current[index] = element;
            }}
            type="button"
            aria-label={emoji}
            aria-pressed={isOn}
            tabIndex={index === active ? 0 : -1}
            onFocus={() => setActive(index)}
            onClick={() => onPick(emoji)}
            data-cy="reaction-option"
            boxSize="9"
            display="grid"
            placeItems="center"
            borderRadius="full"
            fontSize="xl"
            lineHeight="1"
            bg={isOn ? "bg.active" : "transparent"}
            transition="transform 150ms ease, background-color 150ms ease"
            _hover={{
              bg: "bg.hover",
              transform: "scale(1.2)",
              // Still, with less motion: only the tint says it.
              _motionReduce: { transform: "none" },
            }}
            _focusVisible={{
              outline: "2px solid",
              outlineColor: "border.focus",
              outlineOffset: "1px",
            }}
          >
            {emoji}
          </chakra.button>
        );
      })}
    </chakra.div>
  );
}
