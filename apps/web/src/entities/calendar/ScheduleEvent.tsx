import { IconButton } from "@chakra-ui/react";
import type { AssigneeDTO } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";
import { useFeature } from "@/core/access/FeatureContext";
import { FiCalendar } from "@/design-system/foundations/icons";
import { useOpenCalendar } from "@/shared/context/calendar";
export function ScheduleEvent({
  contactId,
  dealId,
  assignee,
}: {
  contactId: string;
  dealId?: string;
  assignee?: AssigneeDTO | null;
}) {
  const open = useOpenCalendar();
  const { t } = useTranslation("calendar");
  const contacts = useFeature("CONTACTS");
  if (!open || !contacts) return null;
  return (
    <IconButton
      size="sm"
      variant="ghost"
      title={t("open")}
      aria-label={t("open")}
      onClick={() =>
        open({
          contactId,
          dealId,
          userId: assignee?.type === "user" ? assignee.id : undefined,
        })
      }
    >
      <FiCalendar />
    </IconButton>
  );
}
