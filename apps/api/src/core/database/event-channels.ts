import { Prisma } from "@generated/prisma/client";

/** The events of a chat, only of these channels: every one of them says its
 *  own, and no other event has one. */
export const ofChannels = (channels: readonly string[]): Prisma.Sql =>
  // NULL = ANY(empty) is false. An event without a channel is still
  // readable by CRM-only connections, even when no channel is enabled.
  Prisma.sql`(NOT (e.payload ? 'channel') OR
    e.payload->>'channel' = ANY(${[...channels]}::text[]))`;
