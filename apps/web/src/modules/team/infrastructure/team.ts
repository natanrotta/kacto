import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { httpClient } from "@/core/http/httpClient";
import type { Role, Invite, Team } from "../domain/team";
import type { PlatformFeature } from "@kacto/shared-types";
export const team = {
  change: (input: {
    id: string;
    action: "TRANSFER" | "REMOVE" | "UPDATE";
    role?: Role;
    features?: PlatformFeature[];
  }) => httpClient.post("/team/members/" + input.id, input),
  list: (params: Team["next"], signal: AbortSignal, search: string) =>
    httpClient.post<never, Team>(
      "/team/list",
      {
        ...params,
        limit: INFINITE_PAGE_SIZE,
        search: search || undefined,
      },
      { signal },
    ),
  invite: (input: Invite) => httpClient.post("/team/invitations", input),
  revoke: (id: string) => httpClient.delete("/team/invitations/" + id),
  preview: (token: string, signal: AbortSignal) =>
    httpClient.post<never, { name: string; role: Role }>(
      "/team/preview",
      {
        token,
      },
      { signal },
    ),
  accept: (token: string) =>
    httpClient.post<never, { accountId: string }>("/team/accept", { token }),
};
