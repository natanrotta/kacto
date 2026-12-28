import { inject, injectable } from "tsyringe";
import {
  channelsFor,
  isFeatureActive,
  type HomeOverviewDTO,
  type HomeFilters,
  type PlatformFeature,
} from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { WorkCapacity } from "@shared/provider/work-capacity";
import type { IConversationsRepository } from "@modules/conversations/domain/repository/conversations-repository.interface";
import type { IHomeRepository } from "../../domain/repository/home-repository.interface";

@injectable()
export class GetHomeUseCase {
  constructor(
    @inject(DI_TOKENS.WorkCapacity) private readonly capacity: WorkCapacity,
    @inject(DI_TOKENS.HomeRepository) private readonly home: IHomeRepository,
    @inject(DI_TOKENS.ConversationsRepository)
    private readonly conversations: Pick<
      IConversationsRepository,
      "dailyActivity"
    >,
  ) {}

  execute(
    accountId: string,
    features: PlatformFeature[],
    timeZone: string,
    filters: HomeFilters = {},
  ): Promise<HomeOverviewDTO> {
    return this.capacity.run(accountId, "reports", async () => {
      const period = await this.home.period(timeZone, new Date(), filters);
      const types = channelsFor(features);
      const [
        activity,
        contacts,
        pipeline,
        email,
        campaigns,
        ai,
        devices,
        approvedTemplates,
      ] = await Promise.all([
        features.includes("INBOX")
          ? this.conversations.dailyActivity(accountId, { ...period, types })
          : undefined,
        features.includes("CONTACTS")
          ? this.home.contacts(accountId, period)
          : undefined,
        features.includes("PIPELINE")
          ? this.home.pipeline(accountId, period, filters)
          : undefined,
        features.includes("EMAIL_MARKETING")
          ? this.home.email(accountId, period)
          : undefined,
        features.includes("EMAIL_MARKETING")
          ? this.home.campaigns(accountId, period.now)
          : undefined,
        features.includes("AI_ACTIONS")
          ? this.home.ai(accountId, period, filters.agentId)
          : undefined,
        features.includes("DEVICES")
          ? this.home.devices(accountId, types)
          : undefined,
        isFeatureActive(features, "TEMPLATES")
          ? this.home.approvedTemplates(accountId)
          : undefined,
      ]);

      const { days } = period;
      const result: HomeOverviewDTO = { days };
      if (activity) {
        const totals = new Map(
          days.map((day) => [day, { received: 0, sent: 0 }]),
        );
        for (const row of activity) {
          const day = totals.get(row.day);
          if (day) {
            day.received += row.inbound;
            day.sent += row.outbound;
          }
        }
        result.messages = [...totals.values()];
      }
      if (contacts) result.contacts = contacts;
      if (pipeline) result.pipeline = pipeline;
      if (email) result.email = email;
      if (campaigns) result.campaigns = campaigns;
      if (ai) result.ai = ai;
      if (devices) result.devices = devices;
      if (approvedTemplates !== undefined)
        result.approvedTemplates = approvedTemplates;
      return result;
    });
  }
}
