import {
  hashKey,
  type QueryKey,
  type QueryClient,
} from "@tanstack/react-query";
import type { AccountSeatDTO } from "@pingo/shared-types";

type Principal = { id: string; active?: AccountSeatDTO } | null;
export function permissionScope(user: Principal) {
  const seat = user?.active;
  return hashKey([
    user?.id,
    seat?.id,
    seat?.role,
    seat?.owner,
    seat?.tagOptions,
    [...(seat?.features ?? [])].sort(),
  ]);
}

let scope = permissionScope(null);
export function scopedHash(key: QueryKey) {
  return hashKey([scope, key]);
}

/** Rotate before mounting the new tree. The public key prefixes still support targeted invalidation. */
export function setQueryScope(client: QueryClient, user: Principal) {
  const next = permissionScope(user);
  if (next === scope) return false;
  scope = next;
  client.clear();
  return true;
}
