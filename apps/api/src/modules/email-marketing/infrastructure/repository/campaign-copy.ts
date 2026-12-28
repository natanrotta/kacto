import type { EmailCampaignCopy } from "@modules/email-marketing/domain/entity/email-campaign.entity";

/** What a campaign's row copied of its template, in the one body it has;
 *  `null` in a draft (the CHECK `email_campaign_copy_chk` keeps it set past
 *  one). */
export function campaignCopyOf(row: {
  subject: string | null;
  html: string | null;
  text: string | null;
}): EmailCampaignCopy | null {
  const { subject, html, text } = row;
  if (subject === null) return null;
  if (html !== null) return { subject, format: "HTML", html, text: null };
  if (text !== null) return { subject, format: "TEXT", html: null, text };
  return null;
}
