import { InMemoryDevicesRepository } from "@modules/devices/test/in-memory-devices.repository";
import { makeInteraction } from "@modules/instagram/test/instagram.factory";
import { mockInstagramInteractionsRepository } from "@modules/instagram/test/mock-instagram.repositories";

import { ListInstagramRepliesUseCase } from "./list-instagram-replies.use-case";

describe("ListInstagramRepliesUseCase", () => {
  const devices = new InMemoryDevicesRepository();
  devices.seedInstagram({ id: "ig-1", accountId: "account-1" });

  it("reads one interaction of a device of the account", async () => {
    const interactions = mockInstagramInteractionsRepository();
    const interaction = makeInteraction({ deviceId: "ig-1" });
    interactions.find.mockResolvedValue(interaction);
    const out = await new ListInstagramRepliesUseCase(
      devices,
      interactions,
    ).execute("account-1", "ig-1", interaction.id, {});
    expect(out.meta).toEqual({ limit: 20, mode: "cursor", nextCursor: null });
    expect(interactions.find).toHaveBeenCalledWith("ig-1", interaction.id, {
      limit: 20,
    });
    interactions.find.mockClear();
    const list = new ListInstagramRepliesUseCase(devices, interactions);
    await expect(
      list.execute("other", "ig-1", interaction.id, {}),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      list.execute("account-1", "ig-1", interaction.id, { cursor: "bad" }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(interactions.find).not.toHaveBeenCalled();
  });
});
