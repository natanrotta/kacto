import { MergeContacts } from "./bulk-actions/MergeContacts";
import { BulkActionsBar } from "@/modules/contacts/components/bulk-actions/BulkActionsBar";

import type { ContactsView } from "../hooks/useContactsPageController";
export function ContactsSelection({
  canTag,
  tags,
  selectedIds,
  removeCompleted,
  setPendingDelete,
  bulk,
  clearSelection,
  finishMerge,
  runBulk,
}: Pick<
  ContactsView,
  | "canTag"
  | "tags"
  | "selectedIds"
  | "removeCompleted"
  | "setPendingDelete"
  | "bulk"
  | "clearSelection"
  | "finishMerge"
  | "runBulk"
>) {
  return (
    <>
      {selectedIds.size > 0 ? (
        <BulkActionsBar
          ids={selectedIds}
          kind="contact"
          canTag={canTag}
          onDone={removeCompleted}
          tags={tags}
          isBusy={bulk.isPending}
          onAddTag={(tagId) => runBulk({ action: "addTag", tagId })}
          onRemoveTag={(tagId) => runBulk({ action: "removeTag", tagId })}
          onDelete={() =>
            setPendingDelete({ kind: "selected", count: selectedIds.size })
          }
          onClear={clearSelection}
        >
          {selectedIds.size === 2 && (
            <MergeContacts
              key={[...selectedIds].join()}
              ids={[...selectedIds]}
              busy={bulk.isPending}
              onDone={finishMerge}
            />
          )}
        </BulkActionsBar>
      ) : null}
    </>
  );
}
