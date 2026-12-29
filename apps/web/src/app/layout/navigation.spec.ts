import { describe, expect, it } from "vitest";
import type { AccountSeatDTO } from "@kacto/shared-types";
import { navigationFor } from "./navigation";

const seat = (features: AccountSeatDTO["features"]): AccountSeatDTO => ({
  id: "a-1",
  name: "Conta",
  role: "USER",
  owner: false,
  features,
});
const idsFor = (features: AccountSeatDTO["features"]) =>
  navigationFor(seat(features)).map(({ id }) => id);

describe("navigationFor", () => {
  it("keeps Home and Settings available without module permissions", () => {
    expect(idsFor([])).toEqual(["home", "settings"]);
  });

  it("shows the marketplace only to who can create some kind of model", () => {
    expect(idsFor(["TAGS"])).toEqual(["home", "settings", "marketplace"]);
    expect(idsFor(["INBOX"])).toEqual(["home", "inbox", "settings"]);
  });

  // The marketplace has custom fields for contacts.
  it("shows each area by its own feature", () => {
    expect(idsFor(["INBOX", "CONTACTS", "DEVICES"])).toEqual([
      "home",
      "inbox",
      "contacts",
      "settings",
      "marketplace",
    ]);
  });
});
