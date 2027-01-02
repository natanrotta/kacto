export { ContactsPage } from "@/modules/contacts/pages/ContactsPage";
export { ChatContact } from "@/modules/contacts/components/ChatContact";
export {
  useContactQuery,
  useContactsInfiniteQuery,
} from "@/modules/contacts/application/queries/useContacts";
export { ContactModal } from "@/modules/contacts/components/contact-modal/ContactModal";
export { ContactFormFields } from "@/modules/contacts/components/contact-form/ContactFormFields";
export { useContactForm } from "@/modules/contacts/hooks/useContactForm";
export { TagSelect } from "@/modules/contacts/components/tags/TagSelect";
export {
  useTagsInfiniteQuery,
  useTagsQuery,
} from "@/modules/contacts/application/queries/useTags";
export { useCreateTagMutation } from "@/modules/contacts/application/mutations/useTagsMutations";
export type {
  CampaignOption,
  Contact,
  ContactCampaignFilter,
  ContactFilter,
  TagWithCount,
} from "@/modules/contacts/domain/entities/Contact";
export { NO_CAMPAIGN_FILTER } from "@/modules/contacts/domain/entities/Contact";
export { CampaignsFilterMenu } from "@/modules/contacts/components/filters/CampaignsFilterMenu";
export { TagChip } from "@/modules/contacts/components/tags/TagChip";
export { TagPicker } from "@/modules/contacts/components/tags/TagPicker";
export { TagsFilterMenu } from "@/modules/contacts/components/filters/TagsFilterMenu";
export { canHaveRecipients } from "@/modules/contacts/application/utils/campaignFilter";
export { TagColorPicker } from "@/modules/contacts/components/tags/TagColorPicker";
export { TagDot } from "@/modules/contacts/components/tags/TagDot";
export { tagColorToken, tagTint } from "@/modules/contacts/utils/tagColors";
export { ContactImportModal } from "@/modules/contacts/components/imports/ContactImportModal";
export { ContactImportWidget } from "@/modules/contacts/components/imports/ContactImportWidget";
export { BulkActionsBar } from "./components/bulk-actions/BulkActionsBar";
export { AvatarGalleryModal } from "./components/AvatarGalleryModal";

export { useSelectedFilterIdsQuery } from "./application/queries/useCampaignOptions";
export { useContactDealsTabController } from "./hooks/useContactDealsTabController";
export { contactSearchFilter } from "./application/utils/contactSearchFilter";
