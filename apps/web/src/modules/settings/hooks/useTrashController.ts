import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  TRASH_ENTITIES,
  canViewTrash,
  type TrashEntity,
  type PlatformFeature,
  type TrashItemDTO,
  type TrashRefDTO,
} from "@kacto/shared-types";
import { useNotify } from "@/shared/hooks/useNotify";
import { useTrash } from "../application/queries/useTrash";
import { useRestoreTrash } from "../application/mutations/useRestoreTrash";

export type TrashProps = {
  openTeam: () => void;
  scope: string;
  features: readonly PlatformFeature[];
};
const ref = ({ entity, id, generation, version }: TrashRefDTO) => ({
  entity,
  id,
  generation,
  version,
});
const key = (item: TrashRefDTO) =>
  item.entity + item.id + item.generation + item.version;
export function useTrashController({ scope, features }: TrashProps) {
  const { t } = useTranslation("settings");
  const { showSuccess } = useNotify();
  const kinds = TRASH_ENTITIES.filter((kind) => canViewTrash(features, kind));
  const [entity, setEntity] = useState<TrashEntity>(kinds[0] ?? "contact");
  const [selection, select] = useState<TrashItemDTO | null>(null);
  const [skipped, skip] = useState<string[]>([]);
  const [name, rename] = useState("");
  const { list, preview } = useTrash(
    scope,
    entity,
    selection ? ref(selection) : null,
  );
  const restore = useRestoreTrash();
  const toggle = (item: TrashRefDTO) =>
    skip((last) =>
      last.includes(key(item))
        ? last.filter((k) => k !== key(item))
        : [...last, key(item)],
    );
  const checked = (item: TrashItemDTO) =>
    !item.conflict && !skipped.includes(key(item));
  const choose = (item: TrashItemDTO | null) => {
    if (restore.isPending) return;
    rename("");
    skip([]);
    restore.reset();
    select(item);
  };
  const confirm = () => {
    if (!selection || !preview.isSuccess || restore.isPending) return;
    restore.mutate(
      {
        target: ref(selection),
        dependents: preview.data.filter(checked).map(ref),
        ...(name.trim() ? { name: name.trim() } : {}),
      },
      {
        onSuccess: () => {
          select(null);
          showSuccess(t("trash.restored"));
        },
      },
    );
  };
  return {
    t,
    tabs: kinds.map((value) => ({ value, label: t("trash." + value) })),
    entity,
    change: (val: string) => setEntity(val as TrashEntity),
    list,
    preview,
    restore,
    selection,
    choose,
    toggle,
    checked,
    confirm,
    name,
    rename,
    rows: list.data?.pages.flatMap((page) => page.items) ?? [],
  };
}
