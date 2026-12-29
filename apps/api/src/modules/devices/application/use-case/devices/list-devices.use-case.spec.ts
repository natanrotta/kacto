import { ListDevicesUseCase } from "./list-devices.use-case";
import { RegisterDeviceUseCase } from "./register-device.use-case";
import { InMemoryDevicesRepository } from "@modules/devices/test/in-memory-devices.repository";

const ACCOUNT_A = "account-a";
const ACCOUNT_B = "account-b";

describe("ListDevicesUseCase", () => {
  let devices: InMemoryDevicesRepository;

  beforeEach(() => {
    devices = new InMemoryDevicesRepository();
  });

  it("pages devices by creation and ID and rejects a cursor after access changes", async () => {
    const list = new ListDevicesUseCase(devices);
    const createdAt = new Date();
    const ids = Array.from(
      { length: 21 },
      () => devices.seed({ accountId: ACCOUNT_A, createdAt }).id,
    ).sort();
    const first = await list.page(ACCOUNT_A, {}, ids);
    const cursor = first.meta.nextCursor!;
    expect(first.items.map((d) => d.id)).toEqual(ids.slice(0, 20));
    expect(
      (await list.page(ACCOUNT_A, { cursor }, [...ids].reverse())).items.map(
        (d) => d.id,
      ),
    ).toEqual(ids.slice(20));
    await expect(
      list.page(ACCOUNT_A, { cursor }, ids.slice(1)),
    ).rejects.toThrow();
  });

  it("returns an empty array when the account has no devices", async () => {
    const result = (await new ListDevicesUseCase(devices).page(ACCOUNT_A, {}))
      .items;
    expect(result).toEqual([]);
  });

  it("returns the public projection (no webhookSecret)", async () => {
    await new RegisterDeviceUseCase(devices).execute(ACCOUNT_A, { name: "a" });
    await new RegisterDeviceUseCase(devices).execute(ACCOUNT_A, { name: "b" });

    const result = (await new ListDevicesUseCase(devices).page(ACCOUNT_A, {}))
      .items;

    expect(result).toHaveLength(2);
    expect(result[0]).not.toHaveProperty("webhookSecret");
    expect(result.map((device) => device.name)).toContain("a");
  });

  it("checks channel and visible IDs before deciding whether the choice is ambiguous", async () => {
    const useCase = new ListDevicesUseCase(devices);
    const selected = devices.seedOfficial({ accountId: ACCOUNT_A });
    devices.seedOfficial({ accountId: ACCOUNT_B });
    for (let i = 0; i < 4; i++) devices.seed({ accountId: ACCOUNT_A });
    expect(
      await useCase.execute(ACCOUNT_A, undefined, ["WHATSAPP"]),
    ).toHaveLength(2);
    expect(
      await useCase.execute(ACCOUNT_A, [selected.id], ["WHATSAPP"]),
    ).toEqual([]);
    expect(
      await useCase.execute(ACCOUNT_A, undefined, ["WHATSAPP_OFFICIAL"]),
    ).toMatchObject([{ id: selected.id }]);
  });

  it("lists both types together", async () => {
    devices.seed({ accountId: ACCOUNT_A });
    devices.seedOfficial({ accountId: ACCOUNT_A });
    devices.seedOfficial({ accountId: ACCOUNT_B });

    const result = (await new ListDevicesUseCase(devices).page(ACCOUNT_A, {}))
      .items;

    expect(result.map(({ type }) => type).sort()).toEqual([
      "WHATSAPP",
      "WHATSAPP_OFFICIAL",
    ]);
  });

  it("intersects visibility with ownership and denies an empty allowlist", async () => {
    const allowed = devices.seed({ accountId: ACCOUNT_A });
    const other = devices.seed({ accountId: ACCOUNT_B });
    devices.seed({ accountId: ACCOUNT_A });
    const list = new ListDevicesUseCase(devices);
    expect(
      (await list.page(ACCOUNT_A, {}, [allowed.id, other.id])).items.map(
        (d) => d.id,
      ),
    ).toEqual([allowed.id]);
    expect((await list.page(ACCOUNT_A, {}, [])).items).toEqual([]);
  });

  it("only lists devices owned by the requesting account (R1)", async () => {
    await new RegisterDeviceUseCase(devices).execute(ACCOUNT_A, { name: "a" });
    await new RegisterDeviceUseCase(devices).execute(ACCOUNT_B, { name: "b" });

    const result = (await new ListDevicesUseCase(devices).page(ACCOUNT_A, {}))
      .items;

    expect(result).toHaveLength(1);
    expect(result[0]?.name).toBe("a");
  });
});
