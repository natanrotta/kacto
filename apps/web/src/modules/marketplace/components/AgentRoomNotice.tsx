import { MAX_AGENTS_PER_ACCOUNT } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";
import { Notice } from "@/design-system/feedback/Notice";

interface AgentRoomNoticeProps {
  /** How many more agents fit in the account. */
  room: number;
  /** They can be left out one by one. */
  isKit: boolean;
}

/** More agents than the account has places for. */
export function AgentRoomNotice({ room, isKit }: AgentRoomNoticeProps) {
  const { t } = useTranslation("marketplace");
  return (
    <Notice tone="error">
      {t("agents.over", {
        count: room,
        context: isKit ? "kit" : undefined,
        limit: MAX_AGENTS_PER_ACCOUNT,
      })}
    </Notice>
  );
}
