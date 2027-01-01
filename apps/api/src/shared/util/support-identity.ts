import { createHash } from "node:crypto";

/** What a support session carries of the Google account that opened it. */
export const supportIdentity = (googleId: string): string =>
  createHash("sha256").update(googleId).digest("hex");
