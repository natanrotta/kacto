import { MAX_CUSTOM_TEMPLATES_PER_ACCOUNT } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { Notice } from "@/design-system/feedback/Notice";

/** From how many places left on the user is told of the limit. */
const FEW = 10;

interface FieldRoomNoticeProps {
  /** How many more models of custom fields fit in the account. */
  room: number;
  isOver: boolean;
  /** The models can be left out one by one. */
  isKit: boolean;
}

/** The limit of models of custom fields, when it is near or passed. */
export function FieldRoomNotice({ room, isOver, isKit }: FieldRoomNoticeProps) {
  const { t } = useTranslation("marketplace");
  if (!isOver && room >= FEW) return null;
  return (
    <Notice tone={isOver ? "error" : "info"}>
      {t(isOver ? "fields.over" : "fields.room", {
        count: room,
        context: isKit ? "kit" : undefined,
        limit: MAX_CUSTOM_TEMPLATES_PER_ACCOUNT,
      })}
    </Notice>
  );
}
