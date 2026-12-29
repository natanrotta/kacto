import type { DeviceType } from "@pingo/shared-types";

type Channel = "WHATSAPP_WEB" | "WHATSAPP_CLOUD" | "INSTAGRAM";

/** The channel of a chat's identities (SQL: `chat_channel`). */
export const CHAT_CHANNEL: Record<DeviceType, Channel> = {
  WHATSAPP: "WHATSAPP_WEB",
  WHATSAPP_OFFICIAL: "WHATSAPP_CLOUD",
  INSTAGRAM: "INSTAGRAM",
};

interface Identity {
  channel: string;
  identifier_type: string;
  scope: string | null;
  external_id: string;
}

/** Caller orders newest first. A sender id must match the receiving
 * device (Instagram) or its business account (WhatsApp Cloud). */
export function chatIdentity(
  type: DeviceType,
  deviceId: string,
  officialAccount: string | null,
  identities: readonly Identity[],
) {
  const channel = CHAT_CHANNEL[type];
  const latest = (kind: string, scope?: string) =>
    identities.find(
      (row) =>
        row.channel === channel &&
        row.identifier_type === kind &&
        (scope === undefined || scope === row.scope),
    )?.external_id ?? null;
  return {
    phone: latest("PHONE"),
    username: latest("IG_USERNAME"),
    igsid: latest("IGSID", deviceId),
    bsuid: officialAccount === null ? null : latest("BSUID", officialAccount),
  };
}
