import { deleteDeviceFiles } from "@shared/util/stored-folders";
vi.mock("@shared/util/stored-folders", () => ({ deleteDeviceFiles: vi.fn() }));
import {
  makeCredentials,
  makeTarget,
} from "@modules/instagram/test/instagram.factory";
import { makeInstagramContext } from "@modules/instagram/test/instagram.sut";

import { InMemoryCacheProvider } from "@test/mocks/in-memory-cache.provider";
import { DeleteInstagramDeviceUseCase } from "./delete-instagram-device.use-case";

function setup() {
  const context = makeInstagramContext();
  context.accounts.findByInstagramIdInternal.mockResolvedValue(null);
  const cache = new InMemoryCacheProvider();

  const sut = new DeleteInstagramDeviceUseCase(
    context.accounts,
    context.graph,
    context.instagram,
    context.logger,
    cache,
  );
  return { ...context, sut, cache };
}

describe("DeleteInstagramDeviceUseCase", () => {
  it("evicts the cached ref of the device once it is deleted", async () => {
    const { sut, cache } = setup();
    await cache.set(
      "device-ref:device-1",
      JSON.stringify({
        id: "device-1",
        accountId: "account-1",
        type: "INSTAGRAM",
      }),
    );
    await sut.execute("account-1", "user-1", "device-1");
    expect(cache.has("device-ref:device-1")).toBe(false);
  });

  it("deletes, then asks Meta to stop calling", async () => {
    const { sut, accounts, graph } = setup();
    await sut.execute("account-1", "user-1", "device-1");
    expect(accounts.delete).toHaveBeenCalledWith("account-1", "device-1");
    expect(graph.unsubscribe).toHaveBeenCalledWith({
      instagramId: "17841473733036743",
      token: "ig-token",
    });
  });

  it("keeps the media and profile during the restore window", async () => {
    const { sut } = setup();
    await sut.execute("account-1", "user-1", "device-1");
    expect(deleteDeviceFiles).not.toHaveBeenCalled();
  });

  it("keeps the files of a device that could not be deleted", async () => {
    const { sut, accounts } = setup();
    accounts.delete.mockRejectedValue(new Error("no database"));
    await expect(
      sut.execute("account-1", "user-1", "device-1"),
    ).rejects.toThrow("no database");
    expect(deleteDeviceFiles).not.toHaveBeenCalled();
  });

  it("retires without contacting object storage", async () => {
    const { sut, graph } = setup();
    await expect(
      sut.execute("account-1", "user-1", "device-1"),
    ).resolves.toBeUndefined();
    expect(graph.unsubscribe).toHaveBeenCalled();
  });

  it("does not unsubscribe an account that was registered again meanwhile", async () => {
    const { sut, accounts, graph } = setup();
    accounts.findByInstagramIdInternal.mockResolvedValue(
      makeTarget({ deviceId: "device-2" }),
    );
    await sut.execute("account-1", "user-1", "device-1");
    expect(graph.unsubscribe).not.toHaveBeenCalled();
  });

  it("a token that does not work never keeps the device", async () => {
    const { sut, accounts, graph, logger } = setup();
    graph.unsubscribe.mockRejectedValue(new Error("refused"));
    await sut.execute("account-1", "user-1", "device-1");
    expect(accounts.delete).toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalled();
    accounts.findCredentials.mockResolvedValue(
      makeCredentials({ token: null }),
    );
    graph.unsubscribe.mockClear();
    await sut.execute("account-1", "user-1", "device-1");
    expect(graph.unsubscribe).not.toHaveBeenCalled();
  });
});
