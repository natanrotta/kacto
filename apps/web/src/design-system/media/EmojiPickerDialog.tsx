import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { lazy, Suspense } from "react";
import { Skeleton } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { useColorMode } from "@/design-system/primitives/color-mode";
import { AppModal } from "@/design-system/overlays/AppModal";

// Lazy-load the picker and only the local data for the active language.
const EmojiPicker = lazy(() => import("emoji-picker-react/cdn"));
const datasets = {
  pt: () => import("emoji-picker-react/data/emojis-pt"),
  en: () => import("emoji-picker-react/data/emojis-en"),
  es: () => import("emoji-picker-react/data/emojis-es"),
};

export function EmojiPickerDialog({
  title,
  onClose,
  onSelect,
}: {
  title: string;
  onClose: () => void;
  onSelect: (emoji: string) => void;
}) {
  return (
    <AppModal
      isOpen
      onClose={onClose}
      title={title}
      size="sm"
      hideFooter
      isBodyFlush
    >
      <EmojiPickerPanel
        onSelect={(emoji) => {
          onSelect(emoji);
          onClose();
        }}
      />
    </AppModal>
  );
}

export function EmojiPickerPanel({
  onSelect,
  height = "min(430px, 100dvh - 165px)",
}: {
  onSelect: (emoji: string) => void;
  height?: string;
}) {
  const { colorMode } = useColorMode();
  const { i18n } = useTranslation();
  const lang = i18n.language.split("-")[0];
  return (
    <Suspense
      fallback={
        <DelayedSkeleton>
          <Skeleton h={height} />
        </DelayedSkeleton>
      }
    >
      <EmojiPicker
        theme={colorMode}
        emojiStyle="apple"
        emojiData={datasets[lang === "pt" || lang === "es" ? lang : "en"]}
        lazyLoadEmojis
        width="100%"
        height={height}
        previewConfig={{ showPreview: false }}
        onEmojiClick={({ emoji }) => {
          onSelect(emoji);
        }}
        style={{ border: "none" }}
      />
    </Suspense>
  );
}
