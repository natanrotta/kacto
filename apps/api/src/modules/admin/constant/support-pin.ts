/** How long a PIN lives, and how long after the Google step a resend is taken. */
export const SUPPORT_PIN_MINUTES = 5;
/** Seconds between two sends to the same support user. */
export const SUPPORT_PIN_COOLDOWN = 60;
/** Guesses a single PIN takes before it stops answering. */
export const SUPPORT_PIN_ATTEMPTS = 5;
/**
 * Wrong guesses one support user takes, across PINs, before the sign-in locks:
 * a new PIN every minute would otherwise renew the guesses without end.
 */
export const SUPPORT_PIN_FAILURES = 15;
/** Minutes the sign-in of that user stays locked. */
export const SUPPORT_PIN_LOCK_MINUTES = 60;
