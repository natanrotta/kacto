import { useState } from "react";
import { Box, Button } from "@chakra-ui/react";
import { FIELD_HEIGHT } from "@kacto/theme";
import type { TagColor } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";
import { FiShuffle } from "@/design-system/foundations/icons";
import { TagColorPicker, TagDot } from "@/modules/contacts";
import {
  PopoverRoot,
  PopoverTrigger,
  PopoverContent,
} from "@/design-system/primitives/popover";

export function EventColor({
  value,
  onChange,
}: {
  value: TagColor | null;
  onChange: (color: TagColor | null) => void;
}) {
  const { t } = useTranslation(["calendar", "contacts"]);
  const [open, setOpen] = useState(false);
  return (
    <PopoverRoot
      open={open}
      onOpenChange={(e) => setOpen(e.open)}
      positioning={{ placement: "bottom-end", strategy: "fixed" }}
      lazyMount
      unmountOnExit
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={t("color")}
          title={value ? t("contacts:colors." + value) : t("random")}
          aria-description={value ? t("contacts:colors." + value) : t("random")}
          boxSize={FIELD_HEIGHT}
          px="0"
        >
          {value ? (
            <TagDot color={value} size="md" />
          ) : (
            <FiShuffle aria-hidden />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent portalled={false} w="auto" p="3">
        <Box w="min(18rem, calc(100vw - 4rem))">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            mb="2"
            w="full"
            justifyContent="start"
            aria-pressed={!value}
            onClick={() => {
              onChange(null);
              setOpen(false);
            }}
          >
            <FiShuffle aria-hidden />
            {t("random")}
          </Button>
          <TagColorPicker
            value={value ?? ""}
            onChange={(color) => {
              onChange(color);
              setOpen(false);
            }}
          />
        </Box>
      </PopoverContent>
    </PopoverRoot>
  );
}
