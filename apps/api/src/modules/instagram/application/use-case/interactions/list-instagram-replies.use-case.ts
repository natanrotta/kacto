import { inject, injectable } from "tsyringe";
import {
  PAGE_SIZE,
  type CursorPage,
  type InstagramReplyDTO,
} from "@kacto/shared-types";
import { decodeCursor } from "@shared/util/page-cursor";
import { replyCursor } from "@modules/instagram/domain/entity/instagram-interaction.entity";
import { DI_TOKENS } from "@core/container/tokens";
import type { IDevicesRepository } from "@modules/devices/domain/repository/devices-repository.interface";
import type { IInstagramInteractionsRepository } from "@modules/instagram/domain/repository/instagram-interactions-repository.interface";
import { NotFoundError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";

/** A page of answers to a comment or mention on the selected device. */
@injectable()
export class ListInstagramRepliesUseCase {
  constructor(
    @inject(DI_TOKENS.DevicesRepository)
    private readonly devicesRepository: IDevicesRepository,
    @inject(DI_TOKENS.InstagramInteractionsRepository)
    private readonly interactions: IInstagramInteractionsRepository,
  ) {}

  async execute(
    accountId: string,
    deviceId: string,
    interactionId: string,
    query: { cursor?: string | undefined; limit?: number | undefined },
  ): Promise<CursorPage<InstagramReplyDTO>> {
    const limit = query.limit ?? PAGE_SIZE;
    const after = query.cursor
      ? decodeCursor(replyCursor(deviceId, interactionId).decode(query.cursor))
      : null;
    const device = await this.devicesRepository.findInstagram(
      accountId,
      deviceId,
    );
    const interaction =
      device &&
      (await this.interactions.find(device.id, interactionId, {
        limit,
        ...(after && { after }),
      }));
    if (!interaction) {
      throw new NotFoundError(
        "Interaction not found",
        undefined,
        ErrorCodes.NOT_FOUND,
      );
    }
    const data = interaction.toJSON(new Date());
    return {
      items: data.replies,
      meta: {
        mode: "cursor",
        limit,
        nextCursor: data.repliesNextCursor ?? null,
      },
    };
  }
}
