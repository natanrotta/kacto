import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QUICK_TEXT_SHORTCUT, type QuickTextDTO } from "@kacto/shared-types";
import { useDebounce } from "@/shared/hooks/useDebounce";
import { useQuickTexts } from "@/modules/conversations/application/queries/useQuickTexts";
import { useQuickTextMutations } from "@/modules/conversations/application/mutations/useQuickTextMutations";

export function useQuickTextsPanelController() {
  const { t } = useTranslation("conversations");
  const [search, setSearch] = useState("");
  const term = useDebounce(search.trim(), 300);
  const query = useQuickTexts(term, { retainRows: true });
  const [editing, setEditing] = useState<QuickTextDTO | null | undefined>();
  const [deleting, setDeleting] = useState<QuickTextDTO | null>(null);
  const { remove } = useQuickTextMutations();
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  return {
    t,
    search,
    term,
    setSearch,
    query,
    editing,
    setEditing,
    deleting,
    setDeleting,
    remove,
    items,
  };
}
export function useQuickTextEditor(
  item: QuickTextDTO | null,
  close: () => void,
) {
  const { t } = useTranslation("conversations");
  const [title, setTitle] = useState(item?.title ?? "");
  const [shortcut, setShortcut] = useState(item?.shortcut ?? "");
  const [body, setBody] = useState(item?.body ?? "");
  const { save, conflict } = useQuickTextMutations();
  const invalid = !QUICK_TEXT_SHORTCUT.test(shortcut);
  const disabled = !title.trim() || invalid || !body.trim();
  const submit = () => {
    if (disabled || save.isPending) return;
    save.mutate(
      { input: { title, shortcut, body }, id: item?.id },
      { onSuccess: close },
    );
  };
  const changeShortcut = (value: string) => {
    if (conflict) save.reset();
    setShortcut(value.replace(/^\//, ""));
  };
  return {
    t,
    title,
    setTitle,
    shortcut,
    changeShortcut,
    body,
    setBody,
    save,
    disabled,
    submit,
    error: conflict
      ? t("quick.duplicate")
      : shortcut && invalid
        ? t("quick.invalid")
        : undefined,
  };
}
