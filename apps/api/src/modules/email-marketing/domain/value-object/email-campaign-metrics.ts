import type {
  EmailCampaignCountsDTO,
  EmailCampaignMetricsDTO,
  EmailFormat,
  EmailRate,
} from "@kacto/shared-types";

/** What a campaign's recipients went through, beyond their status: each a
 *  count of rows whose date is set (an event sets it once). */
export interface EmailCampaignTally {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  unsubscribed: number;
  /** The newest change of a recipient. */
  lastActivityAt: Date | null;
}

export const emptyCampaignTally = (): EmailCampaignTally => ({
  sent: 0,
  delivered: 0,
  opened: 0,
  clicked: 0,
  unsubscribed: 0,
  lastActivityAt: null,
});

/** `part ÷ whole`, or `null` when there is nothing to divide by or one of
 *  them is not measured. */
export const rateOf = (part: number | null, whole: number | null): EmailRate =>
  part !== null && whole ? part / whole : null;

/**
 * The funnel and its rates: delivered of sent, opened and clicked of
 * delivered, clicked of opened. The problems are statuses (a recipient is
 * counted under one only); the funnel steps are dates (a complaint after
 * a delivery still counts as delivered). Raw text has no pixel: its opens are
 * not measured (`null`, never 0), and neither are its clicks until one is
 * told.
 */
export function campaignMetrics(
  counts: EmailCampaignCountsDTO,
  tally: EmailCampaignTally,
  format: EmailFormat,
): EmailCampaignMetricsDTO {
  const isText = format === "TEXT";
  const opened = isText ? null : tally.opened;
  const clicked = isText ? tally.clicked || null : tally.clicked;
  return {
    audience: counts.total,
    sent: tally.sent,
    delivered: tally.delivered,
    opened,
    clicked,
    bounced: counts.BOUNCED,
    complained: counts.COMPLAINED,
    failed: counts.FAILED,
    suppressed: counts.SUPPRESSED,
    unsubscribed: tally.unsubscribed,
    skipped: counts.SKIPPED,
    rates: {
      delivered: rateOf(tally.delivered, tally.sent),
      opened: rateOf(opened, tally.delivered),
      clicked: rateOf(clicked, tally.delivered),
      clickedOfOpened: rateOf(clicked, opened),
    },
    lastActivityAt: tally.lastActivityAt?.toISOString() ?? null,
  };
}
