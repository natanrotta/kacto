import type { Prisma } from "@generated/prisma/client";
import { prisma } from "@core/database/prisma/prisma-client";

export async function currentInvitationMail(id: string, email: string) {
  const invite = await prisma.account_invite.findFirst({
    where: {
      id,
      email,
      status: "PENDING",
      expires_at: { gt: new Date() },
      account: { deleted_at: null },
    },
    select: { account_id: true, invited_by: true, role: true },
  });
  if (!invite) return false;
  return !!(await prisma.account_membership.findFirst({
    where: {
      account_id: invite.account_id,
      user_id: invite.invited_by,
      role: "ADMIN",
      deleted_at: null,
      user: { deleted_at: null, status: "ACTIVE" },
      ...(invite.role === "ADMIN" && { is_owner: true }),
    },
    select: { id: true },
  }));
}

export async function revokeUndeliveredInvitation(
  tx: Prisma.TransactionClient,
  id: string,
) {
  await tx.account_invite.updateMany({
    where: { id, status: "PENDING" },
    data: { status: "REVOKED" },
  });
}
