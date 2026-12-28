import { memo, useState } from "react";
import { Button, chakra, Grid, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { PIPELINE_EMOJIS } from "@pingo/shared-types";

import { FiSmile } from "@/design-system/foundations/icons";
import { EmojiPickerDialog } from "@/design-system/media/EmojiPickerDialog";

interface EmojiGridProps {
  value: string;
  onChange: (emoji: string) => void;
}

export const EmojiGrid = memo(function EmojiGrid({
  value,
  onChange,
}: EmojiGridProps) {
  const { t } = useTranslation("pipeline");
  const [open, setOpen] = useState(false);
  const custom = !PIPELINE_EMOJIS.some((emoji) => emoji === value);
  return (
    <Grid
      role="group"
      aria-label={t("groupModal.emoji")}
      templateColumns="repeat(9, minmax(0, 1fr))"
      gap="1"
      data-cy="pipeline-emoji-grid"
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
      <Button
        type="button"
        gridColumn="1 / -1"
        size="sm"
        variant="outline"
        mt="1"
        onClick={() => setOpen(true)}
        data-cy="pipeline-emoji-more"
        aria-haspopup="dialog"
      >
        {custom ? (
          <Text as="span" fontSize="lg">
            {value}
          </Text>
        ) : (
          <FiSmile />
        )}
        {t("groupModal.moreEmojis")}
      </Button>
      {open && (
        <EmojiPickerDialog
          title={t("groupModal.chooseEmoji")}
          onClose={() => setOpen(false)}
          onSelect={onChange}
        />
      )}
    </Grid>
  );
});
