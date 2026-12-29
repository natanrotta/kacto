import { DI_TOKENS } from "@core/container/tokens";
import type { JobHandler, JobWorkers } from "@core/provider/queue";
import { RefreshDeviceProfileUseCase } from "@modules/devices/application/use-case/device-profiles";
import { DEVICE_PROFILE_QUEUE } from "@modules/devices/infrastructure/provider/job-device-profile-queue.provider";
import { mockDeviceProfilesRepository } from "@modules/devices/test/mock-device-profiles.repository";
import { runDeviceProfile, startDeviceProfileJobs } from "./device-profile.job";

const registry = vi.hoisted(() => new Map<unknown, unknown>());
vi.mock("tsyringe", async (importOriginal) => ({
  ...((await importOriginal()) as object),
  container: { resolve: (token: unknown) => registry.get(token) },
}));

describe("the device-profile job", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  const refresh = { execute: vi.fn() };
  const logger = { warn: vi.fn() };
  let profiles: ReturnType<typeof mockDeviceProfilesRepository>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now, toFake: ["Date"] });
    profiles = mockDeviceProfilesRepository();
    refresh.execute.mockResolvedValue(undefined);
    registry
      .set(DI_TOKENS.DeviceProfilesRepository, profiles)
      .set(RefreshDeviceProfileUseCase, refresh);
  });
  afterEach(() => vi.useRealTimers());

  it("refreshes the device it was asked for", async () => {
    await runDeviceProfile({ deviceId: "d-1" }, logger);
    expect(refresh.execute).toHaveBeenCalledExactlyOnceWith({
      deviceId: "d-1",
    });
    expect(profiles.endInternal).not.toHaveBeenCalled();
  });

  it("retries a manual request twice with the same revision and settles only that revision", async () => {
    const enqueue = vi.fn().mockResolvedValue(undefined);
    registry.set(DI_TOKENS.JobQueue, { enqueue });
    refresh.execute.mockRejectedValue(new Error("offline"));
    const job = { deviceId: "d", requestedAt: 42, replaceAvatarBefore: 40 };
    await runDeviceProfile(job, logger);
    await runDeviceProfile({ ...job, failures: 1 }, logger);
    expect(enqueue.mock.calls).toEqual(
      [1, 2].map((failures) => [
        DEVICE_PROFILE_QUEUE,
        { ...job, failures },
        { key: "d:42", runAt: new Date(now.getTime() + 60000) },
      ]),
    );
    expect(profiles.endInternal).not.toHaveBeenCalled();
    await runDeviceProfile({ ...job, failures: 2 }, logger);
    expect(profiles.endInternal).toHaveBeenCalledExactlyOnceWith(
      "d",
      now,
      new Date(42),
    );
    expect(enqueue).toHaveBeenCalledTimes(2);
  });

  it("an unversioned refresh that fails ends with the old profile", async () => {
    refresh.execute.mockRejectedValueOnce(new TypeError("offline"));
    await expect(
      runDeviceProfile({ deviceId: "d-1" }, logger),
    ).resolves.toBeUndefined();
    expect(profiles.endInternal).toHaveBeenCalledExactlyOnceWith(
      "d-1",
      now,
      null,
    );
    expect(logger.warn).toHaveBeenCalledWith(
      { deviceId: "d-1", error: "TypeError" },
      expect.any(String),
    );
  });

  it("runs its queue in the process", async () => {
    const handlers = new Map<string, JobHandler<object>>();
    const workers: JobWorkers = {
      work: vi.fn(async (name: string, _options, handler) => {
        handlers.set(name, handler as JobHandler<object>);
      }) as JobWorkers["work"],
      schedule: vi.fn(),
    };
    await startDeviceProfileJobs(workers, logger);
    await handlers.get(DEVICE_PROFILE_QUEUE)!({ deviceId: "d-2" });
    expect(refresh.execute).toHaveBeenCalledWith({ deviceId: "d-2" });
  });
});
