import { CHANNEL_CAPABILITIES, channelsFor } from "@pingo/shared-types";
import type { ApiAccess } from "@modules/account/domain/entity/api-token.entity";
import type { ListDevicesUseCase } from "@modules/devices/application/use-case/devices";
import type { PageQuery } from "@shared/util/created-page";

/** Limit the public projection to the token's channels and omit private settings. */
export async function publicDevicePage(
  list: ListDevicesUseCase,
  access: ApiAccess,
  query: PageQuery,
) {
  const types = access.features ? channelsFor(access.features) : undefined;
  const { items, meta } = await list.page(
    access.accountId,
    query,
    undefined,
    types,
  );
  return {
    items: items.map((device) => ({
      id: device.id,
      type: device.type,
      name: device.name,
      identifier: device.identifier,
      status: device.status,
      statusReason: device.statusReason,
      capabilities: CHANNEL_CAPABILITIES[device.type],
      ...(device.type === "WHATSAPP" && {
        outreachPausedUntil: device.outreachPausedUntil,
        lastConnectedAt: device.lastConnectedAt,
      }),
      createdAt: device.createdAt,
    })),
    meta,
  };
}
