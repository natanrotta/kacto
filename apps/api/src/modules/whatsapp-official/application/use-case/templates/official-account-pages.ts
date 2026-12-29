import type { IOfficialAccountsRepository } from "../../../domain/repository/official-accounts-repository.interface";
import { NotFoundError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import { CATALOG_BATCH } from "@shared/util/catalog-batch";

export async function* officialAccountPages(
  accounts: IOfficialAccountsRepository,
  accountId: string,
  deviceId: string | null,
) {
  let after: string | undefined;
  const take = deviceId ? 1 : CATALOG_BATCH;
  for (;;) {
    const rows = await accounts.listAccounts(accountId, {
      after,
      deviceId,
      take,
    });
    if (deviceId) {
      const row = rows.find((waba) => waba.deviceIds.includes(deviceId));
      if (!row)
        throw new NotFoundError(
          "Device not found",
          undefined,
          ErrorCodes.DEVICE_NOT_FOUND,
        );
      yield [row];
      return;
    }
    if (rows.length) yield rows;
    if (rows.length < take) return;
    after = rows.at(-1)!.officialAccountId;
  }
}
