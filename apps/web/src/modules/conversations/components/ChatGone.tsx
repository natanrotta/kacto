import { useTranslation } from "react-i18next";
import { FiInbox } from "@/design-system/foundations/icons";
import { EmptyState } from "@/design-system/feedback/EmptyState";

interface ChatGoneProps {
  onClose: () => void;
}

/** In place of an open conversation that the API does not have any more: it was
 *  joined to another one, or erased. Nothing says which one it is now. */
export function ChatGone({ onClose }: ChatGoneProps) {
  const { t } = useTranslation("conversations");
  return (
    <EmptyState
      icon={FiInbox}
      title={t("gone.title")}
      description={t("gone.description")}
      actionLabel={t("gone.action")}
      onAction={onClose}
    />
  );
}
