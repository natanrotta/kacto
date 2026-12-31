import { Prisma } from "@generated/prisma/client";

import {
  CARRIER_TYPES,
  REACTION_CARRIER_TYPE,
} from "@shared/util/message-carrier";
export * from "@shared/util/message-carrier";
/** Only the authenticated inbox timeline may include internal messages. */
export const TIMELINE_MESSAGES = {
  content_type: { notIn: [...CARRIER_TYPES] },
} satisfies Prisma.messageWhereInput;

export const INBOX_MESSAGES = {
  content_type: { notIn: [...CARRIER_TYPES, "deal_event"] },
} satisfies Prisma.messageWhereInput;

export const NOT_A_CARRIER = {
  content_type: { notIn: [...CARRIER_TYPES, "note", "event", "deal_event"] },
} satisfies Prisma.messageWhereInput;

/** The same in SQL, for `message` under `alias`. */
export const notACarrier = (
  alias: "m" | "message" | "o" | "p" | "w",
): Prisma.Sql =>
  Prisma.sql`${Prisma.raw(alias)}.content_type NOT IN ('reaction', 'revoke', 'note', 'event', 'deal_event')`;

/** What a `message.status` of a reaction we send adds: its `outboxId` names
 *  no message that can be read. */
export const carrierStatus = (
  contentType: string,
): { messageType?: typeof REACTION_CARRIER_TYPE } =>
  contentType === REACTION_CARRIER_TYPE
    ? { messageType: REACTION_CARRIER_TYPE }
    : {};
