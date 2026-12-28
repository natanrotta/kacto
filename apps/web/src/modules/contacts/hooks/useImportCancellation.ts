import { useState } from "react";
import { useCancelContactImportMutation } from "@/modules/contacts/application/mutations/useContactImportsMutations";

export function useImportCancellation(id?: string) {
  const cancel = useCancelContactImportMutation();
  const [isCancelOpen, setCancelOpen] = useState(false);
  const handleConfirmCancel = async () => {
    if (!id || cancel.isPending) return;
    try {
      await cancel.mutateAsync(id);
    } catch {
      /* The mutation reports the error once. */
    } finally {
      setCancelOpen(false);
    }
  };
  return { cancel, isCancelOpen, setCancelOpen, handleConfirmCancel };
}
