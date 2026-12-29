import {
  type ContactFilter,
  NO_CAMPAIGN_FILTER,
} from "@/modules/contacts/domain/entities/Contact";
/** Every contact of the base, or the ones the search (and tags) find on the
 *  server. */
export const contactSearchFilter = (
  search: string,
  tagIds: string[] = [],
): ContactFilter => ({
  search,
  tagIds,
  tagMatch: "any",
  email: "any",
  createdFrom: null,
  createdTo: null,
  campaigns: NO_CAMPAIGN_FILTER,
});
