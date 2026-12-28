import { DEFAULT_BRANDING } from "@pingo/shared-types";
import { GetBrandingUseCase } from "./get-branding.use-case";

it("keeps the default for accounts without branding and scopes the read to the active account", async () => {
  const saved = { ...DEFAULT_BRANDING, displayName: "Acme" };
  const find = vi.fn(async (account: string) =>
    account === "a" ? saved : null,
  );
  const get = new GetBrandingUseCase({ find, save: vi.fn() });
  expect(await get.execute("a")).toEqual(saved);
  expect(await get.execute("b")).toEqual(DEFAULT_BRANDING);
});
