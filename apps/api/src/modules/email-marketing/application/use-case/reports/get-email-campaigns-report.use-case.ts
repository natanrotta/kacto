import {
  cursorScope,
  checkCursorScope,
  decodeCursor,
  encodeCursor,
} from "@shared/util/page-cursor";
import type { WorkCapacity } from "@shared/provider/work-capacity";
import { inject, injectable } from "tsyringe";
import type {
  EmailCampaignDTO,
  EmailCampaignMetricsDTO,
  EmailCampaignStatus,
} from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IEmailCampaignsRepository } from "@modules/email-marketing/domain/repository/email-campaigns-repository.interface";
import { rateOf } from "@modules/email-marketing/domain/value-object/email-campaign-metrics";

/** The most campaigns one report reads, the newest start first. */
export const EMAIL_REPORT_MAX_CAMPAIGNS = 100;

type Results = Omit<EmailCampaignMetricsDTO, "lastActivityAt">;

const COUNTED = [
  "audience",
  "sent",
  "delivered",
  "opened",
  "clicked",
  "bounced",
  "complained",
  "failed",
  "suppressed",
  "unsubscribed",
  "skipped",
] as const satisfies readonly (keyof Results)[];

export interface EmailCampaignResults extends Results {
  id: string;
  name: string;
  subject: string | null;
  status: EmailCampaignStatus;
  startedAt: string | null;
  completedAt: string | null;
}

interface ReportQuery {
  from: Date;
  to: Date;
  cursor?: string | undefined;
}

export interface EmailCampaignsReport {
  nextCursor: string | null;
  totalsScope: "page" | "period";
  from: string;
  to: string;
  /** How many campaigns the totals add up. */
  campaigns: number;
  /** There are more campaigns in the period than the report read. */
  hasMore: boolean;
  totals: Results;
  /** The newest start first. */
  results: EmailCampaignResults[];
}

const totalsOf = (campaigns: EmailCampaignDTO[]): Results => {
  const sums = Object.fromEntries(
    COUNTED.map((key) => [
      key,
      campaigns.reduce((sum, { metrics }) => sum + metrics[key], 0),
    ]),
  ) as Record<(typeof COUNTED)[number], number>;
  return {
    ...sums,
    rates: {
      delivered: rateOf(sums.delivered, sums.sent),
      opened: rateOf(sums.opened, sums.delivered),
      clicked: rateOf(sums.clicked, sums.delivered),
      clickedOfOpened: rateOf(sums.clicked, sums.opened),
    },
  };
};

/**
 * The results of the campaigns whose send started in the period: each one's
 * numbers as they are now (an open counted today belongs to the campaign,
 * whenever it started), and their sum.
 */
@injectable()
export class GetEmailCampaignsReportUseCase {
  constructor(
    @inject(DI_TOKENS.WorkCapacity) private readonly capacity: WorkCapacity,
    @inject(DI_TOKENS.EmailCampaignsRepository)
    private readonly campaigns: IEmailCampaignsRepository,
  ) {}

  async execute(
    accountId: string,
    input: ReportQuery,
  ): Promise<EmailCampaignsReport> {
    return this.capacity.run(accountId, "reports", () =>
      this.perform(accountId, input),
    );
  }

  private async perform(
    accountId: string,
    { from, to, cursor }: ReportQuery,
  ): Promise<EmailCampaignsReport> {
    const scope = cursorScope("reports_email_campaigns", accountId, from, to);
    if (cursor !== undefined) checkCursorScope(scope, cursor.split(".", 1)[0]);
    const found = await this.campaigns.listStartedBetween(
      accountId,
      { from, to },
      EMAIL_REPORT_MAX_CAMPAIGNS + 1,
      cursor ? decodeCursor(cursor.slice(scope.length + 1)) : undefined,
    );
    const campaigns = found
      .slice(0, EMAIL_REPORT_MAX_CAMPAIGNS)
      .map((campaign) => campaign.toJSON());
    const last = campaigns.at(-1);
    const hasMore = found.length > campaigns.length;
    return {
      nextCursor:
        hasMore && last?.startedAt
          ? scope +
            "." +
            encodeCursor({ at: new Date(last.startedAt), id: last.id })
          : null,
      totalsScope: hasMore || cursor ? "page" : "period",
      from: from.toISOString(),
      to: to.toISOString(),
      campaigns: campaigns.length,
      hasMore,
      totals: totalsOf(campaigns),
      results: campaigns.map((campaign) => ({
        id: campaign.id,
        name: campaign.name,
        subject: campaign.subject,
        status: campaign.status,
        startedAt: campaign.startedAt,
        completedAt: campaign.completedAt,
        ...totalsOf([campaign]),
      })),
    };
  }
}
