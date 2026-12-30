const USER_SERVER = "s.whatsapp.net";
const GROUP_SERVER = "g.us";

/** Digits of a phone number, without any mask. */
export const toDigits = (phone: string): string => phone.replace(/\D/g, "");

/** The JID of a phone. Only for when WhatsApp cannot be asked for the canonical
 *  one; the connector resolves it when it sends. */
export const buildUserJid = (digits: string): string =>
  `${digits}@${USER_SERVER}`;

/** The phone (digits) inside a user JID; null for a LID or a group, whose ids
 *  are not phones. */
export const phoneOfJid = (jid: string): string | null =>
  jid.endsWith(`@${USER_SERVER}`) ? (jid.split("@")[0] ?? null) : null;

export const isGroupJid = (jid: string): boolean =>
  jid.endsWith(`@${GROUP_SERVER}`);

/** Only people and groups have chats. A broadcast, newsletter or status has none. */
export const isConversationJid = (jid: string): boolean => {
  const [id, server, extra] = jid.split("@", 3);
  return Boolean(
    id &&
    !/\s/.test(id) &&
    extra === undefined &&
    (server === USER_SERVER || server === GROUP_SERVER || server === "lid"),
  );
};

/** The digits of a phone's jid; null for any other key of a chat. */
export const userPhoneOf = (key: string): string | null =>
  /^(\d+)@s\.whatsapp\.net$/.exec(key)?.[1] ?? null;
