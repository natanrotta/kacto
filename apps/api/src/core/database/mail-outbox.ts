import { prisma } from "./prisma/prisma-client";
import type { Prisma, mail_outbox } from "@generated/prisma/client";
import type { MailIntent } from "@shared/provider/mail-provider.interface";

export async function storeMail(
  tx: Prisma.TransactionClient,
  kind: "verification" | "login" | "reset" | "invite" | "calendar",
  resourceId: string,
  expiresAt: Date,
  intent?: MailIntent,
) {
  if (!intent) return;
  // Stop automatic delivery well before the provider's deduplication window.
  const deadline = new Date(
    Math.min(expiresAt.getTime(), Date.now() + 60 * 60_000),
  );
  await tx.mail_outbox.create({
    data: {
      kind,
      resource_id: resourceId,
      id: intent.id,
      payload: intent.payload,
      expires_at: deadline,
    },
    select: { id: true },
  });
}

/** A timed-out sending lease may already have reached the provider. Remember
 * that uncertainty under the same row lock that increments the attempt. */
export async function claimMail(id: string) {
  const now = new Date();
  const lease = new Date(now.getTime() + 120_000);
  const [row] = await prisma.$queryRaw<mail_outbox[]>`
 UPDATE mail_outbox SET state='sending',next_at=${lease},attempts=attempts+1,
 previously_uncertain=previously_uncertain OR state='sending'
 WHERE id=${id} AND state IN ('pending','sending') AND next_at<=${now}
 RETURNING *`;
  return row;
}
