import {
  ACCOUNT_EVENT_TYPES,
  DEVICE_TYPES,
  channelsFor,
  readableEventTypes,
  type PlatformFeature,
  type ContactDTO,
} from "@kacto/shared-types";
import { ForbiddenError } from "@shared/error";

export type ContactReader = {
  features: readonly PlatformFeature[];
  tagOptions?: boolean;
};
export const readsCounts = (reader?: ContactReader) =>
  !reader || reader.features.includes("TAGS");
const readsTags = (reader?: ContactReader) =>
  readsCounts(reader) || !!reader?.tagOptions;
export function contactInput<
  T extends {
    campaigns?: unknown;
    tagId?: string;
    tagIds?: readonly string[];
    initialTagIds?: readonly string[];
  },
>(body: T, reader?: ContactReader) {
  if (!reader) return body;
  if (body.campaigns && !reader.features.includes("EMAIL_MARKETING"))
    throw new ForbiddenError("Campaign filters unavailable");
  if (readsTags(reader)) return body;
  if (body.tagId || body.tagIds?.length)
    throw new ForbiddenError("Tag selection unavailable");
  // Preserve associations hidden from the editor.
  return { ...body, tagIds: undefined, initialTagIds: undefined };
}
export function visibleContactTags(
  contact: ContactDTO,
  reader?: ContactReader,
): ContactDTO {
  return readsTags(reader) ? contact : { ...contact, tags: [] };
}
export function visibleTags(contacts: ContactDTO[], reader?: ContactReader) {
  return readsTags(reader)
    ? contacts
    : contacts.map((contact) => visibleContactTags(contact, reader));
}
export function contactHistory(reader?: ContactReader) {
  return reader
    ? {
        types: readableEventTypes([...reader.features], readsTags(reader)),
        channels: channelsFor([...reader.features]),
      }
    : { types: ACCOUNT_EVENT_TYPES, channels: DEVICE_TYPES };
}
export function checkImportTags(
  rows: { tags?: unknown[] }[],
  features?: readonly PlatformFeature[],
) {
  if (
    features &&
    !features.includes("TAGS") &&
    rows.some((row) => row.tags?.length)
  )
    throw new ForbiddenError("Tags unavailable");
}
