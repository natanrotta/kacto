import type { IDevicesRepository } from "@modules/devices/domain/repository/devices-repository.interface";
import { NotFoundError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";

/**
 * The devices a dashboard read is filtered by, checked against the account:
 * `undefined` (every device) stays so, and an id the account does not own is
 * not found, never silently dropped. Resolve the set in one tenant-scoped read.
 */
export async function accountDevices(
  devices: IDevicesRepository,
  accountId: string,
  deviceIds: string[] | undefined,
): Promise<string[] | undefined> {
  if (deviceIds === undefined) return undefined;
  const unique = [...new Set(deviceIds)];
  if (!unique.length) return [];
  const owned = await devices.ownedIds(accountId, unique);
  if (owned.length !== unique.length) {
    throw new NotFoundError(
      "Device not found",
      undefined,
      ErrorCodes.DEVICE_NOT_FOUND,
    );
  }
  return unique;
}
