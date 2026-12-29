import { ContactModal } from "@/modules/contacts/components/contact-modal/ContactModal";

import { TagsModal } from "@/modules/contacts/components/tags/TagsModal";

import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";

import type { ContactsView } from "../hooks/useContactsPageController";
export function ContactsDialogs({
  t,
  canManageTags,
  tagsQuery,
  tags,
  contactModal,
  isManagingTags,
  setManagingTags,
  opened,
  pendingDelete,
  setPendingDelete,
  deleteContact,
  confirmDelete,
}: Pick<
  ContactsView,
  | "t"
  | "canManageTags"
  | "tagsQuery"
  | "tags"
  | "contactModal"
  | "isManagingTags"
  | "setManagingTags"
  | "opened"
  | "pendingDelete"
  | "setPendingDelete"
  | "deleteContact"
  | "confirmDelete"
>) {
  return (
    <>
      <ContactModal
        key={opened.opening}
        isOpen={contactModal.open}
        onClose={contactModal.onClose}
        contact={opened.contact}
        tags={tags}
        areTagsLoaded={tagsQuery.isSuccess}
      />
      <TagsModal
        isOpen={canManageTags && isManagingTags}
        onClose={() => setManagingTags(false)}
        tags={tags}
        isLoading={tagsQuery.isLoading}
      />
      <ConfirmDialog
        isOpen={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        isLoading={deleteContact.isPending}
        title={
          pendingDelete?.kind === "selected"
            ? t("bulk.deleteTitle", { count: pendingDelete.count })
            : t("delete.title", {
                name:
                  pendingDelete?.kind === "one"
                    ? pendingDelete.contact.name
                    : "",
              })
        }
        description={
          pendingDelete?.kind === "selected"
            ? t("bulk.deleteDescription")
            : t("delete.description")
        }
        confirmLabel={t("actions.delete")}
      />
    </>
  );
}
