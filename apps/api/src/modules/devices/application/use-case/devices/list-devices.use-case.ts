import { createdPage, type PageQuery } from "@shared/util/created-page";
import { cursorScope } from "@shared/util/page-cursor";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { IDevicesRepository } from "@modules/devices/domain/repository/devices-repository.interface";
import type { DeviceResponseDTO, DeviceType } from "@pingo/shared-types";

/** Lists every registered device (public projection — no webhookSecret). */
@injectable()
export class ListDevicesUseCase {
  constructor(
    @inject(DI_TOKENS.DevicesRepository)
    private readonly devicesRepository: IDevicesRepository,
  ) {}

  async page(
    accountId: string,
    query: PageQuery & {
      channel?: DeviceType;
      search?: string;
      status?: "connected" | "disconnected";
    },
    visibleIds?: readonly string[],
    types?: readonly DeviceType[],
  ) {
    const channels = query.channel
      ? types && !types.includes(query.channel)
        ? []
        : [query.channel]
      : types;
    const scope = cursorScope(
      "devices",
      visibleIds && [...visibleIds].sort(),
      channels,
      query.search,
      query.status,
    );
    const page = createdPage(scope, accountId, query);
    const rows = await this.devicesRepository.page(accountId, {
      take: page.window.take,
      after: page.window.before,
      ids: visibleIds,
      types: channels,
      search: query.search,
      online: query.status ? query.status === "connected" : undefined,
    });
    return page.result(
      rows.slice(0, page.limit).map((d) => d.toJSON()),
      rows.length > page.limit,
    );
  }

  async execute(
    accountId: string,
    visibleIds: readonly string[] | undefined,
    singleChoiceTypes: readonly DeviceType[],
  ): Promise<DeviceResponseDTO[]> {
    const devices = await this.devicesRepository.candidates(
      accountId,
      singleChoiceTypes,
      visibleIds,
    );
    return devices.map((device) => device.toJSON());
  }
}
