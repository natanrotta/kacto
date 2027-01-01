import { useContext } from "react";
import type { UserAvatarRef } from "@kacto/shared-types";
import { AuthContext } from "@/modules/auth/context/authContextValue";

/**
 * The illustration of the signed-in user, for a place that draws "you" with
 * no user at hand (the option of a menu or of a filter).
 * `null` without a session; unlike
 * `useAuth`, it does not need the provider, so a part that only draws it can
 * be rendered alone.
 */
export function useUserAvatarRef(): UserAvatarRef | null {
  return useContext(AuthContext)?.user?.avatarRef ?? null;
}

export function useSessionUserId(): string | null {
  return useContext(AuthContext)?.user?.id ?? null;
}
