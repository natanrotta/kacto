import { createdPage } from "@shared/util/created-page";
import { cursorScope } from "@shared/util/page-cursor";
import type { DeviceType } from "@pingo/shared-types";
import type { IDevicesRepository } from "@modules/devices/domain/repository/devices-repository.interface";
import { NotFoundError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";

export interface ReportDevice {
  deviceId: string;
  name: string;
  type: DeviceType;
}

/** A device page for reports. Totals cover the complete authorized scope. */
export async function reportDevices(
  devices: IDevicesRepository,
  accountId: string,
  deviceId: string | undefined,
  types?: readonly DeviceType[],
  cursor?: string,
) {
  const page = createdPage(
    cursorScope("report-devices", deviceId, types),
    accountId,
    { cursor },
  );
  const rows = await devices.reportPage(accountId, {
    ids: deviceId ? [deviceId] : undefined,
    types,
    take: deviceId ? 1 : page.window.take,
    after: page.window.before,
  });
  if (deviceId && !rows.length)
    throw new NotFoundError(
      "Device not found",
      undefined,
      ErrorCodes.DEVICE_NOT_FOUND,
    );
  const result = page.result(
    rows.slice(0, page.limit).map(({ createdAt, ...row }) => ({
      ...row,
      createdAt: createdAt.toISOString(),
    })),
    rows.length > page.limit,
  );
  return {
    items: result.items.map(({ id, name, type }) => ({
      deviceId: id,
      name,
      type,
    })),
    nextCursor: result.meta.nextCursor,
  };
}
