import { queryKeys } from "@/core/query/queryKeys";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Invite } from "@/modules/team/domain/team";
import { repositories } from "@/core/di/repositories";
import { useNotify } from "@/shared/hooks/useNotify";
import type { AccountSeatDTO } from "@kacto/shared-types";
export function useTeamMutation(account: AccountSeatDTO) {
  const { team } = repositories;

  const { showError } = useNotify();
  const queryKey = ["team", account.id];
  const cache = useQueryClient();
  const action = useMutation({
    mutationFn: (input: Invite | string | Parameters<typeof team.change>[0]) =>
      typeof input === "string"
        ? team.revoke(input)
        : "action" in input
          ? team.change(input)
          : team.invite(input),
    onSuccess: async (_, input) => {
      if (
        typeof input !== "string" &&
        "action" in input &&
        input.action === "TRANSFER"
      ) {
        window.location.reload();
        return;
      }
      if (
        typeof input !== "string" &&
        "action" in input &&
        input.action === "REMOVE"
      )
        await cache.invalidateQueries({
          queryKey: queryKeys.conversations.sectors(),
        });
      await cache.invalidateQueries({ queryKey });
    },
    onError: (error) => showError(error),
  });
  return action;
}
