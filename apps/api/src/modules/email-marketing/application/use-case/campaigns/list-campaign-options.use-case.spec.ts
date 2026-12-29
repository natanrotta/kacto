import { expect, it, vi } from "vitest";
import { ListCampaignOptionsUseCase } from "./list-campaign-options.use-case";
it("scopes campaign-options to the active account and returns only requested fields", async () => {
  const campaignOptions = vi
    .fn()
    .mockResolvedValue(
      ["a", "b"].map((id) => ({ id, name: id, created_at: new Date(0) })),
    );
  const result = await new ListCampaignOptionsUseCase({
    campaignOptions,
  }).execute("account", { limit: 1 });
  expect(campaignOptions).toHaveBeenCalledWith("account", { limit: 1 });
  expect(result).toEqual({
    items: [{ id: "a", name: "a" }],
    nextCursor: { id: "a", at: new Date(0).toISOString() },
  });
});
