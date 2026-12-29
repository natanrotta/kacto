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
  const { colorMode } = useColorMode();
  const { i18n } = useTranslation();
  const lang = i18n.language.split("-")[0];
  return (
    <AppModal
      isOpen
      onClose={onClose}
      title={title}
      size="sm"
      hideFooter
      isBodyFlush
    >
      <Suspense
        fallback={
          <DelayedSkeleton>
            <Skeleton h="min(430px, 100dvh - 165px)" />
          </DelayedSkeleton>
        }
      >
        <EmojiPicker
          theme={colorMode}
          emojiStyle="apple"
          emojiData={datasets[lang === "pt" || lang === "es" ? lang : "en"]}
          lazyLoadEmojis
          width="100%"
          height="min(430px, 100dvh - 165px)"
          previewConfig={{ showPreview: false }}
          onEmojiClick={({ emoji }) => {
            onSelect(emoji);
            onClose();
          }}
          style={{ border: "none" }}
        />
      </Suspense>
    </AppModal>
  );
}
