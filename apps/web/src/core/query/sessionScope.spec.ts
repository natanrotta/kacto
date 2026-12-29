import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { scopedHash, setQueryScope } from "./sessionScope";
import type { AccountSeatDTO } from "@kacto/shared-types";

it("scopes identical filters to account, user and permissions, ignoring feature order", () => {
  const client = new QueryClient({
    defaultOptions: { queries: { queryKeyHashFn: scopedHash } },
  });
  const active: AccountSeatDTO = {
    id: "a",
    name: "a",
    role: "USER",
    owner: false,
    features: ["CONTACTS", "INBOX"],
  };
  const user = { id: "u", active };
  const key = ["contacts", { tag: "1" }];
  setQueryScope(client, user);
  client.setQueryData(key, "private");
  expect(
    setQueryScope(client, {
      ...user,
      active: { ...active, features: ["INBOX", "CONTACTS"] },
    }),
  ).toBe(false);
  expect(client.getQueryData(key)).toBe("private");
  for (const next of [
    { ...user, active: { ...active, features: [] } },
    { ...user, active: { ...active, id: "b" } },
    { ...user, id: "another" },
    null,
  ]) {
    const before = scopedHash(key);
    expect(setQueryScope(client, next)).toBe(true);
    expect(scopedHash(key)).not.toBe(before);
    expect(client.getQueryData(key)).toBeUndefined();
  }
});
