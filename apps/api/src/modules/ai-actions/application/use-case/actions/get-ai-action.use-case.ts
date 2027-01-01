import {
  type CalendarAccess,
  canReadAction,
  calendarAccess,
} from "@modules/ai-actions/domain/value-object/calendar-visibility";
import { actionEvents } from "./ai-action-detail";
import { actionEventDTO } from "@modules/ai-actions/domain/entity/ai-action.entity";
import type { PageQuery } from "@shared/util/created-page";
import { inject, injectable } from "tsyringe";
import type { AiActionDetailDTO, PlatformFeature } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { NoticeMessageBuilder } from "@modules/ai-actions/application/service/notice-message.builder";
import type { INoticeChannel } from "@modules/ai-actions/domain/provider/notice-channel.interface";
import type { IAgentWorksRepository } from "@modules/ai-actions/domain/repository/agent-works-repository.interface";
import type { IAiActionsRepository } from "@modules/ai-actions/domain/repository/ai-actions-repository.interface";
import { aiActionNotFound } from "./ai-action-errors";

export interface GetAiActionInput {
  cursor?: string | undefined;
  accountId: string;
  actionId: string;
  /** Given by an agent: it reads only what it asked for itself. */
  agentId?: string;
  /** Of who reads: what woke the agent is shown only as far as they go. */
  modules?: readonly PlatformFeature[];
}

/** One action with its body and what happened to it; one that waits for an
 *  approval also says what a yes does. */
@injectable()
export class GetAiActionUseCase {
  constructor(
    @inject(DI_TOKENS.AiActionsRepository)
    private readonly actions: IAiActionsRepository,
    @inject(DI_TOKENS.NoticeChannel)
    private readonly channel: INoticeChannel,
    @inject(NoticeMessageBuilder)
    private readonly builder: NoticeMessageBuilder,
    @inject(DI_TOKENS.AgentWorksRepository)
    private readonly works: IAgentWorksRepository,
  ) {}

  async isHiddenCalendarAction(
    accountId: string,
    actionId: string,
    access: CalendarAccess = false,
  ) {
    const action = await this.actions.findById(accountId, actionId);
    return !!action && !canReadAction(action, access);
  }
  async events(accountId: string, actionId: string, query: PageQuery) {
    const page = await actionEvents(this.actions, accountId, actionId, query);
    return { items: page.events.map(actionEventDTO), meta: page.meta };
  }

  async execute({
    accountId,
    actionId,
    agentId,
    modules,
    cursor,
  }: GetAiActionInput): Promise<AiActionDetailDTO> {
    const action = await this.actions.findById(accountId, actionId);
    // The same answer for "not yours" and "does not exist".
    if (
      !action ||
      (agentId && action.agentId !== agentId) ||
      (modules && !canReadAction(action, calendarAccess(modules)))
    ) {
      throw aiActionNotFound();
    }
    const page = await actionEvents(this.actions, accountId, actionId, {
      cursor,
    });
    // D22: the fixed line "Se você aprovar: …", the same text as the notice's.
    const effect =
      action.status === "pending"
        ? this.builder.effectOf(
            action.kind,
            await this.channel.languageOf(accountId),
          )
        : null;
    const work =
      action.workId &&
      (await this.works.findById(
        { accountId, agentId: action.agentId },
        action.workId,
        modules,
      ));
    return {
      ...action.toDetailJSON(page.events, effect),
      ...page.continuation,
      work: work ? work.toOriginJSON() : null,
    };
  }
}
