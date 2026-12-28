import { useMemo } from "react";

import { useTranslation } from "react-i18next";
import {
  canHaveRecipients,
  useContactsInfiniteQuery,
  useTagsQuery,
  type CampaignOption,
  type Contact,
  type ContactFilter,
} from "@/modules/contacts";
import { useEmailCampaignsQuery } from "@/modules/email-marketing/application/queries/useEmailCampaigns";
import {
  selectedCount,
  type AudienceFilter,
  type AudienceSelection,
} from "@/modules/email-marketing/utils/newCampaign";

export interface CampaignAudiencePickerProps {
  filter: AudienceFilter;
  selection: AudienceSelection;
  onChange: (next: {
    filter: AudienceFilter;
    selection: AudienceSelection;
  }) => void;
  error?: string;
}
export function useCampaignAudiencePickerController({
  filter,
  selection,
  onChange,
  error,
}: CampaignAudiencePickerProps) {
  const { t } = useTranslation("emailMarketing");
  const { data: tags = [] } = useTagsQuery();
  const { data: campaigns } = useEmailCampaignsQuery();
  const campaignOptions = useMemo<CampaignOption[]>(
    () =>
      (campaigns ?? [])
        .filter(canHaveRecipients)
        .map((campaign) => ({ id: campaign.id, name: campaign.name })),
    [campaigns],
  );
  const listFilter = useMemo<ContactFilter>(
    () => ({
      search: filter.search.trim(),
      tagIds: filter.tagIds,
      tagMatch: filter.tagMatch,
      email: "with",
      createdFrom: null,
      createdTo: null,
      campaigns: filter.campaigns,
    }),
    [filter],
  );
  const list = useContactsInfiniteQuery(listFilter);
  const contacts = useMemo<Contact[]>(
    () => list.data?.pages.flatMap((page) => page.contacts) ?? [],
    [list.data],
  );
  const total = list.data?.pages[0]?.total ?? 0;
  const picked = useMemo(
    () => new Set(selection.mode === "ids" ? selection.ids : []),
    [selection],
  );
  const isAll = selection.mode === "filter";
  const allLoadedPicked =
    total > 0 &&
    !list.hasNextPage &&
    contacts.every((contact) => picked.has(contact.id));
  const isAllChecked = isAll || allLoadedPicked;

  /** A new filter keeps the contacts ticked one by one, and drops "all of
   *  the filter", which was about the old one. */
  const changeFilter = (next: AudienceFilter) => {
    onChange({
      filter: next,
      selection:
        selection.mode === "filter" ? { mode: "ids", ids: [] } : selection,
    });
  };
  const toggleTag = (tagId: string) =>
    changeFilter({
      ...filter,
      tagIds: filter.tagIds.includes(tagId)
        ? filter.tagIds.filter((id) => id !== tagId)
        : [...filter.tagIds, tagId],
    });
  const toggleContact = (id: string) => {
    if (isAll) return;
    const ids = picked.has(id)
      ? [...picked].filter((item) => item !== id)
      : [...picked, id];
    onChange({ filter, selection: { mode: "ids", ids } });
  };

  /** Every contact of the filter, however many: the API resolves the
   *  filter when the campaign is created. */
  const selectAll = () => {
    if (isAllChecked) {
      const shown = new Set(contacts.map((contact) => contact.id));
      onChange({
        filter,
        selection: {
          mode: "ids",
          ids: isAll ? [] : [...picked].filter((id) => !shown.has(id)),
        },
      });
      return;
    }
    onChange({ filter, selection: { mode: "filter", total } });
  };

  const count = selectedCount(selection);
  return {
    filter,
    error,
    t,
    tags,
    campaignOptions,
    list,
    contacts,
    total,
    picked,
    isAll,
    isAllChecked,
    changeFilter,
    toggleTag,
    toggleContact,
    selectAll,
    count,
  };
}
