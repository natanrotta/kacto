import { AppError } from "@/core/errors/AppError";
import type { MergeBlockReason } from "@kacto/shared-types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMergePreview } from "../application/queries/useMergePreview";
import { useMergeContacts } from "../application/mutations/useMergeContacts";
import { useNotify } from "@/shared/hooks/useNotify";
export function useMergeContactsController(ids: string[], onDone: () => void) {
  const { t } = useTranslation("contacts");
  const [open, setOpen] = useState(false);
  const [swap, flip] = useState(false);
  const [secondaryFields, setFields] = useState<string[]>([]);
  const [typed, type] = useState("");
  const primary = ids[swap ? 1 : 0]!,
    secondary = ids[swap ? 0 : 1]!;
  const preview = useMergePreview({ primary, secondary }, open);
  const mutation = useMergeContacts();
  const { showSuccess } = useNotify();
  function clear() {
    setFields([]);
    type("");
    mutation.reset();
  }
  function close() {
    if (!mutation.isPending) {
      setOpen(false);
      clear();
    }
  }
  const failure = mutation.error ?? preview.error;
  function errorText() {
    if (failure instanceof AppError) {
      if (failure.statusCode === 403) return t("merge.forbidden");
      const reason = (
        failure.details as { reason?: MergeBlockReason } | undefined
      )?.reason;
      if (
        reason === "openChats" ||
        reason === "pending" ||
        reason === "differentIdentities"
      )
        return t(`merge.${reason}`);
    }
    return t("merge.conflict");
  }
  const ready =
    typed.trim() === t("merge.keyword") &&
    !!preview.data &&
    !preview.isFetching &&
    !preview.isError &&
    !mutation.isError &&
    !mutation.isPending;
  function confirm() {
    if (!ready || !preview.data) return;
    mutation.mutate(
      {
        primary,
        secondary,
        revision: preview.data.revision,
        useSecondary: secondaryFields,
      },
      {
        onSuccess: () => {
          setOpen(false);
          showSuccess(t("merge.success"));
          onDone();
        },
      },
    );
  }
  return {
    open,
    start: () => {
      clear();
      setOpen(true);
    },
    switchPrimary: () => {
      clear();
      flip(!swap);
    },
    preview,
    mutation,
    t,
    ready,
    errorText,
    typed,
    type,
    close,
    confirm,
    secondaryFields,
    toggle: (id: string) =>
      setFields((old) =>
        old.includes(id) ? old.filter((v) => v !== id) : [...old, id],
      ),
  };
}
