import { accountDevices } from "./account-devices";
import { InMemoryDevicesRepository } from "@modules/devices/test/in-memory-devices.repository";
it("checks all requested devices in one scoped read and preserves request order", async () => {
  const devices = new InMemoryDevicesRepository();
  const a = devices.seed({ accountId: "a" }).id;
  const b = devices.seed({ accountId: "a" }).id;
  const c = devices.seed({ accountId: "b" }).id;
  const lookup = vi.spyOn(devices, "ownedIds");
  expect(await accountDevices(devices, "a", [b, a, b])).toEqual([b, a]);
  expect(lookup).toHaveBeenCalledExactlyOnceWith("a", [b, a]);
  await expect(accountDevices(devices, "a", [a, c])).rejects.toMatchObject({
    statusCode: 404,
  });
});
