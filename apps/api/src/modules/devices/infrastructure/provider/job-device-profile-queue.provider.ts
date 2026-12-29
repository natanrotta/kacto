import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { IDeviceProfileQueue } from "@modules/devices/domain/provider/device-profile-queue.interface";
import type { IJobQueue } from "@shared/provider";

export const DEVICE_PROFILE_QUEUE = "device-profile";

import type { DeviceProfileWork } from "@modules/devices/domain/value-object/device-profile";
export type DeviceProfileJob = DeviceProfileWork & { failures?: number };
export const profileJobKey = ({ deviceId, requestedAt }: DeviceProfileJob) =>
  requestedAt == null ? deviceId : deviceId + ":" + requestedAt;

@injectable()
export class JobDeviceProfileQueue implements IDeviceProfileQueue {
  constructor(@inject(DI_TOKENS.JobQueue) private readonly queue: IJobQueue) {}

  refresh(
    deviceId: string,
    replaceAvatarBefore?: number,
    requestedAt?: number,
  ): Promise<void> {
    const job = {
      deviceId,
      replaceAvatarBefore,
      requestedAt: requestedAt ?? null,
    };
    return this.queue.enqueue(DEVICE_PROFILE_QUEUE, job, {
      key: profileJobKey(job),
    });
  }
}
