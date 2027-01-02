import { ServiceUnavailableError } from "@shared/error";
import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { prisma } from "@core/database/prisma/prisma-client";
import type {
  IJobQueue,
  IContentCipher,
  IMailProvider,
  SendMailInput,
} from "@shared/provider";
import type { JobWorkers } from "@core/provider/queue";
import { MAIL_QUEUE } from "@core/provider/mail/deferred-mail";
import { currentCalendarMail } from "@modules/calendar/infrastructure/repository/calendar-mail";
import { claimMail } from "@core/database/mail-outbox";
import {
  expireUndeliveredCode,
  currentAuthMail,
} from "@modules/auth/infrastructure/repository/mail-eligibility";
import {
  revokeUndeliveredInvitation,
  currentInvitationMail,
} from "@modules/team/infrastructure/repository/invitation-mail";

const SWEEP = "transactional-mail-recovery";
const MAX_ATTEMPTS = 4;
const due = () => ({
  state: { in: ["pending", "sending"] },
  next_at: { lte: new Date() },
});
type Message = {
  input: SendMailInput;
  version?: number;
  challengeHash?: string;
};

/** Claim before network I/O. A worker death leaves a lease that the sweeper
 * can recover. Every submission uses the same provider idempotency key. */
export async function deliverMail(
  id: string,
  cipher: IContentCipher,
  provider: IMailProvider,
) {
  const row = await claimMail(id);
  if (!row) return;
  const claim = { id, state: "sending", attempts: row.attempts };
  const finish = async (
    outcome: "sent" | "failed" | "cancelled" | "uncertain",
    receipt?: string,
    challengeHash?: string,
  ) => {
    const state =
      row.previously_uncertain && outcome !== "sent" ? "uncertain" : outcome;
    const update = {
      where: claim,
      data: { state, receipt, finished_at: new Date(), payload: null },
    };
    if (state !== "failed") {
      await prisma.mail_outbox.updateMany(update);
      return;
    }
    // An older lease must never invalidate a newer send or an accepted invitation.
    await prisma.$transaction(async (tx) => {
      const result = await tx.mail_outbox.updateMany(update);
      if (!result.count) return;
      if (row.kind === "invite")
        await revokeUndeliveredInvitation(tx, row.resource_id);
      else if (row.kind !== "calendar")
        await expireUndeliveredCode(
          tx,
          row.kind,
          row.resource_id,
          challengeHash,
        );
    });
  };
  if (row.expires_at <= new Date() || row.attempts > MAX_ATTEMPTS)
    return finish("cancelled");
  const raw = row.payload && cipher.open("mail:" + id, row.payload);
  if (!raw) return finish("failed");
  const { input, version, challengeHash } = JSON.parse(raw) as Message;
  const current =
    row.kind === "calendar"
      ? await currentCalendarMail(id, input.to)
      : row.kind === "invite"
        ? await currentInvitationMail(row.resource_id, input.to)
        : await currentAuthMail(
            row.kind,
            row.resource_id,
            input.to,
            version,
            challengeHash,
          );
  if (!current) return finish("cancelled");
  if (!provider.submit) throw new Error("Idempotent mail provider unavailable");
  let receipt: string;
  try {
    receipt = await provider.submit(input, "mail-" + id);
  } catch (error) {
    const failure =
      error instanceof ServiceUnavailableError
        ? (error.details as { failure?: string } | undefined)?.failure
        : undefined;
    if (failure === "permanent")
      return finish("failed", undefined, challengeHash);
    // Unknown outcomes are replayed only against an idempotent transport.
    if (row.attempts >= MAX_ATTEMPTS)
      return finish(
        failure === "transient" ? "failed" : "uncertain",
        undefined,
        challengeHash,
      );
    const delay = 30_000 * 2 ** (row.attempts - 1);
    await prisma.mail_outbox.updateMany({
      where: claim,
      data: {
        state: "pending",
        previously_uncertain:
          row.previously_uncertain || failure !== "transient",
        next_at: new Date(Date.now() + delay),
      },
    });
    return;
  }
  await finish("sent", receipt);
}

export async function recoverMail(queue: IJobQueue) {
  const batch = await prisma.mail_outbox.findMany({
    where: due(),
    orderBy: [{ next_at: "asc" }, { id: "asc" }],
    select: { id: true },
    take: 100,
  });
  for (let offset = 0; offset < batch.length; offset += 10) {
    await Promise.all(
      batch
        .slice(offset, offset + 10)
        .map(({ id }) => queue.enqueue(MAIL_QUEUE, { id }, { key: id })),
    );
  }
  await prisma.mail_outbox.deleteMany({
    where: { finished_at: { lt: new Date(Date.now() - 30 * 86400000) } },
    limit: 500,
  });
}

export async function startMailJobs(queue: JobWorkers & IJobQueue) {
  await queue.work<{ id: string }>(MAIL_QUEUE, { concurrency: 4 }, ({ id }) =>
    deliverMail(
      id,
      container.resolve<IContentCipher>(DI_TOKENS.SecretCipher),
      container.resolve<IMailProvider>(DI_TOKENS.MailProvider),
    ),
  );
  await queue.work(SWEEP, { concurrency: 1 }, () => recoverMail(queue));
  await queue.schedule(SWEEP, "* * * * *");
}
