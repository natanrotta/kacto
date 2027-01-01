import { useSyncExternalStore } from "react";

/** Whether the import modal is open: one modal, opened from the contacts
 *  page or from the widget over any page. */
type OpenView = "hub" | "upload" | null;
let view: OpenView = null;
const listeners = new Set<() => void>();

const setOpen = (next: OpenView) => {
  if (view === next) return;
  view = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const openContactImportModal = () => setOpen("hub");
export const retryContactImport = () => setOpen("upload");
export const closeContactImportModal = () => setOpen(null);

export function useContactImportModal() {
  const open = useSyncExternalStore(subscribe, () => view);
  return {
    isOpen: open !== null,
    startUpload: open === "upload",
    open: openContactImportModal,
    close: closeContactImportModal,
  };
}
