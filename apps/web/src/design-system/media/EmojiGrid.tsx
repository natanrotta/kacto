import { memo, useState } from "react";
import { Button, chakra, Grid, Text } from "@chakra-ui/react";
import {
  PopoverContent,
  PopoverTrigger,
  PopoverRoot,
} from "@/design-system/primitives/popover";
import { PIPELINE_EMOJIS } from "@kacto/shared-types";

import { FiSmile } from "@/design-system/foundations/icons";
import { EmojiPickerPanel } from "@/design-system/media/EmojiPickerDialog";

interface EmojiGridProps {
  label: string;
  moreLabel: string;
  dataCy?: string;
  value: string;
  onChange: (emoji: string) => void;
}

export const EmojiGrid = memo(function EmojiGrid({
  label,
  moreLabel,
  dataCy = "emoji",
  value,
  onChange,
}: EmojiGridProps) {
  const [open, setOpen] = useState(false);
  const custom = !PIPELINE_EMOJIS.some((emoji) => emoji === value);
  return (
    <Grid
      role="group"
      aria-label={label}
      templateColumns="repeat(9, minmax(0, 1fr))"
      gap="1"
      data-cy={dataCy + "-grid"}
    >
      {PIPELINE_EMOJIS.map((emoji) => {
        const isChosen = emoji === value;
        return (
          <chakra.button
            key={emoji}
            type="button"
            aria-label={emoji}
            aria-pressed={isChosen}
            onClick={() => onChange(emoji)}
            display="grid"
            placeItems="center"
            h="9"
            fontSize="lg"
            borderRadius="8px"
            borderWidth="2px"
            borderColor={isChosen ? "border.brand" : "transparent"}
            bg={isChosen ? "bg.muted" : undefined}
            _hover={{ bg: "bg.hover" }}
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
      <PopoverRoot
        lazyMount
        unmountOnExit
        open={open}
        onOpenChange={(e) => setOpen(e.open)}
        positioning={{ placement: "top-start", strategy: "fixed", gutter: 6 }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            gridColumn="1 / -1"
            size="sm"
            variant="outline"
            mt="1"
            data-cy={dataCy + "-more"}
            aria-haspopup="dialog"
          >
            {custom ? (
              <Text as="span" fontSize="lg">
                {value}
              </Text>
            ) : (
              <FiSmile />
            )}
            {moreLabel}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          portalled={false}
          aria-label={moreLabel}
          w="min(360px, 100vw - 48px)"
          overflow="hidden"
          p="0"
          borderRadius="xl"
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              event.target instanceof HTMLInputElement
            )
              event.preventDefault();
          }}
        >
          <EmojiPickerPanel
            height="min(350px, var(--available-height))"
            onSelect={(emoji) => {
              setOpen(false);
              onChange(emoji);
            }}
          />
        </PopoverContent>
      </PopoverRoot>
    </Grid>
  );
});
