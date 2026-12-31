import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type SectorDTO,
  type TagColor,
  type SectorMemberDTO,
  type AccountSeatDTO,
  PICKER_SEARCH_MAX_LENGTH,
  SECTOR_MEMBER_LIMIT,
} from "@kacto/shared-types";
import { useTeamInfiniteQuery } from "@/modules/team";
import { useDebounce } from "@/shared/hooks/useDebounce";
import { useSectors } from "../application/queries/useSectors";
import { useSectorMutations } from "../application/mutations/useSectorMutations";

export function useSectorsPanelController() {
  const { t } = useTranslation("conversations");
  const [search, setSearch] = useState("");
  const [member, setMember] = useState<SectorMemberDTO | null>(null);
  const { items, query, term } = useSectors(
    search,
    true,
    true,
    undefined,
    member?.id,
  );
  const [editing, setEditing] = useState<SectorDTO | null | undefined>();
  const detail = useSectors("", !!editing, true, editing?.id);
  const [deleting, setDeleting] = useState<SectorDTO | null>(null);
  const { remove } = useSectorMutations();
  return {
    t,
    search,
    setSearch,
    term,
    items,
    member,
    setMember,
    query,
    editing,
    detail,
    setEditing,
    deleting,
    setDeleting,
    remove,
  };
}

export function useSectorEditor(
  seat: AccountSeatDTO,
  item: SectorDTO | null,
  close: () => void,
) {
  const { t } = useTranslation("conversations");
  const [tab, setTab] = useState("sector");
  const [name, setName] = useState(item?.name ?? "");
  const [color, setColor] = useState<TagColor>(item?.color ?? "blue");
  const [emoji, setEmoji] = useState(item?.emoji ?? "💬");
  const [members, setMembers] = useState<SectorMemberDTO[]>(
    item?.members ?? [],
  );
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const { list, options } = useSectorPeople(seat, search, open);
  const toggle = (person: SectorMemberDTO) =>
    setMembers((current) =>
      current.some((m) => m.id === person.id)
        ? current.filter((m) => m.id !== person.id)
        : current.length >= SECTOR_MEMBER_LIMIT
          ? current
          : [...current, person],
    );
  const { save, conflict } = useSectorMutations();
  const disabled = !name.trim() || conflict;
  const submit = () => {
    if (disabled || save.isPending) return;
    save.mutate(
      {
        input: {
          name: name.trim(),
          emoji,
          color,
          membershipIds: members.map((m) => m.id),
        },
        ...(item && { id: item.id }),
      },
      { onSuccess: close, onError: () => setTab("sector") },
    );
  };
  const changeName = (value: string) => {
    if (conflict) save.reset();
    setName(value);
  };
  return {
    t,
    name,
    changeName,
    tab,
    setTab,
    emoji,
    setEmoji,
    color,
    setColor,
    members,
    atLimit: members.length >= SECTOR_MEMBER_LIMIT,
    toggle,
    search,
    setSearch,
    setOpen,
    options,
    list,
    disabled,
    save,
    conflict,
    submit,
  };
}

export function useSectorPeople(
  seat: AccountSeatDTO,
  search: string,
  open: boolean,
) {
  const term = useDebounce(
    search.trim().slice(0, PICKER_SEARCH_MAX_LENGTH),
    250,
  );
  const { data, list } = useTeamInfiniteQuery(seat, term, { enabled: open });
  const options =
    data?.members.map(({ id, user }) => ({
      id,
      name: user.name,
      email: user.email,
      avatarRef: user.avatar_ref,
    })) ?? [];
  return {
    list,
    options,
    searching: term !== search.trim().slice(0, PICKER_SEARCH_MAX_LENGTH),
  };
}
