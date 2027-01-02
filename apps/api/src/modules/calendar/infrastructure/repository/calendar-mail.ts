import { prisma } from "@core/database/prisma/prisma-client";
import { hasModules } from "@core/database/account-features";
import { digest } from "../../application/service/calendar-invite";

/** A system delivery has only the opaque outbox id. Stale jobs never send. */
export async function currentCalendarMail(mail_id: string, to: string) {
  const row = await prisma.calendar_event.findFirst({
    where: {
      mail_id,
      deleted_at: null,
      invite_hash: { not: null },
      invite_email_hash: digest(to),
      status: "scheduled",
      starts_at: { gt: new Date() },
      account: hasModules("CALENDAR", "CONTACTS"),
      contact: { deleted_at: null, email: to },
    },
    select: { id: true },
  });
  return !!row;
}
