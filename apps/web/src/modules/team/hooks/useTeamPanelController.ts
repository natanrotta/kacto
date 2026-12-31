import { useDebounce } from "@/shared/hooks/useDebounce";

import { useState } from "react";

import { useTranslation } from "react-i18next";
import { effectiveFeatures, type AccountSeatDTO } from "@kacto/shared-types";

import { useTeamInfiniteQuery } from "@/modules/team/application/queries/useTeam";
import type { Team } from "@/modules/team/domain/team";

export function useTeamPanelController({
  account,
}: {
  account: AccountSeatDTO;
}) {
  const { t } = useTranslation("settings");
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search.trim(), 300);
  const term = search.trim() ? debounced : "";
  const { data, list, action } = useTeamInfiniteQuery(account, term, {
    retainRows: true,
  });
  const [editor, setEditor] = useState<"invite" | Team["members"][number]>();
  const [pending, setPending] = useState<{
    id: string;
    action: "REMOVE" | "TRANSFER";
    email: string;
  }>();
  const member = editor === "invite" ? undefined : editor;
  const rows = [...(data?.members ?? []), ...(data?.invitations ?? [])].map(
    (row) => ({
      row,
      email: "user" in row ? row.user.email : row.email,
      owner: "user" in row && row.is_owner,
      features: effectiveFeatures({
        account: account.features,
        role: row.role,
        membership: row.features.map((f) => f.key),
      }),
    }),
  );

  return {
    account,
    t,
    search,
    setSearch,
    term,
    data,
    list,
    action,
    editor,
    setEditor,
    pending,
    setPending,
    member,
    rows,
  };
}
