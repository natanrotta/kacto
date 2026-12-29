import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { IJobQueue } from "@shared/provider/job-queue.interface";
import { runOrAskAgain, type JobWorkers } from "@core/provider/queue";
import { RefreshDeviceProfileUseCase } from "@modules/devices/application/use-case/device-profiles";
import type { IDeviceProfilesRepository } from "@modules/devices/domain/repository/device-profiles-repository.interface";
import {
  DEVICE_PROFILE_QUEUE,
  profileJobKey,
  type DeviceProfileJob,
} from "@modules/devices/infrastructure/provider/job-device-profile-queue.provider";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";

/** Refreshes at once in each process. */
export const DEVICE_PROFILE_CONCURRENCY = 2;

/** Manual requests carry a durable revision. Only that revision can commit a
 * photo, so delayed retries and a repeated delivery cannot replace newer work.
 * Connection hints and jobs sent before revisions keep their original behavior. */
export async function runDeviceProfile(
  job: DeviceProfileJob,
  logger: Pick<ILoggerProvider, "warn">,
): Promise<void> {
  const { deviceId, requestedAt, failures = 0 } = job;
  const run = () => container.resolve(RefreshDeviceProfileUseCase).execute(job);
  const failed = (error: unknown) =>
    logger.warn(
      { deviceId, error: error instanceof Error ? error.name : "unknown" },
      "the profile of a device was not refreshed",
    );
  if (requestedAt != null && failures < 2) {
    await runOrAskAgain(
      run,
      (runAt) =>
        container
          .resolve<IJobQueue>(DI_TOKENS.JobQueue)
          .enqueue(
            DEVICE_PROFILE_QUEUE,
            { ...job, failures: failures + 1 },
            { key: profileJobKey(job), runAt },
          ),
      failed,
    );
    return;
  }
  try {
    await run();
  } catch (error) {
    await container
      .resolve<IDeviceProfilesRepository>(DI_TOKENS.DeviceProfilesRepository)
      .endInternal(
        deviceId,
        new Date(),
        requestedAt == null ? null : new Date(requestedAt),
      );
    failed(error);
  }
}

export async function startDeviceProfileJobs(
  workers: JobWorkers,
  logger: Pick<ILoggerProvider, "warn">,
): Promise<void> {
  await workers.work<DeviceProfileJob>(
    DEVICE_PROFILE_QUEUE,
    { concurrency: DEVICE_PROFILE_CONCURRENCY },
    (job) => runDeviceProfile(job, logger),
  );
}
