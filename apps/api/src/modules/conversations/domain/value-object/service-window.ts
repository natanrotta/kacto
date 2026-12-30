/** The message still has to reach Meta, whose clock is not ours. */
const MARGIN_MS = 60_000;

/**
 * Meta's 24 h window: while it is open, anything can be sent, and outside of it
 * only a template. Nothing ever closes it: it is open while its end is ahead.
 */
export const hasWindow = (closesAt: Date | null, now: Date): boolean =>
  closesAt !== null && closesAt.getTime() - now.getTime() > MARGIN_MS;

const HUMAN_REPLY_MS = 7 * 24 * 60 * 60 * 1000;

/** Instagram only, with Meta's Human Agent: until when a person of the team,
 *  and nothing automatic, may answer what the person did at `actedAt`. */
export const humanReplyEnd = (actedAt: Date | null): Date | null =>
  actedAt && new Date(actedAt.getTime() + HUMAN_REPLY_MS);
