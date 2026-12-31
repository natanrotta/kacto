import { env } from "@core/config";
import { BulkSubmissions } from "./bulk-submissions";
import { activeRoute, type Executor } from "@core/database/bulk-capacity";
import { sendBullSignal } from "../worker/bulk-signals";
import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { prisma } from "@core/database/prisma/prisma-client";
import { logger } from "@core/http/logger";
import type { Prisma, bulk_operation } from "@generated/prisma/client";
import type { BulkOperationDTO } from "@kacto/shared-types";
import {
  describe,
  type Command,
  type Owner,
  type BulkFailure,
  type BulkStore,
} from "../../application/bulk-operations";
import type { IJobQueue } from "@shared/provider";
import { identify, needsTagPreparation, selectionVersion } from "./bulk-intent";
import { allowed } from "@core/database/bulk-permission";
import { ConflictError, ForbiddenError, NotFoundError } from "@shared/error";
export const BULK_QUEUE = "crm-bulk";
// Timestamps have millisecond precision. Break ties by insertion order,
// keeping pre-migration operations first and ordered by their existing IDs.
export const bulkQueueOrder: Prisma.bulk_operationOrderByWithRelationInput[] = [
  { created_at: "asc" },
  { ordinal: { sort: "asc", nulls: "first" } },
  { id: "asc" },
];
export const summaryColumns = {
  id: true,
  kind: true,
  action: true,
  total: true,
  prepared: true,
  cancelled_at: true,
  dead_at: true,
  processed: true,
  failed: true,
  attempts: true,
  created_at: true,
  finished_at: true,
  retry_at: true,
  user_id: true,
} as const;
export function summary(
  row: Pick<bulk_operation, keyof typeof summaryColumns>,
): BulkOperationDTO {
  return {
    id: row.id,
    kind: row.kind as BulkOperationDTO["kind"],
    action: row.action as BulkOperationDTO["action"],
    status: row.cancelled_at
      ? "cancelled"
      : row.finished_at
        ? row.failed === row.total
          ? "failed"
          : row.failed
            ? "partial"
            : "completed"
        : row.retry_at
          ? "retrying"
          : row.prepared || row.processed
            ? "running"
            : "queued",
    total: row.total,
    prepared: row.prepared,
    cancelledAt: row.cancelled_at?.toISOString() ?? null,
    deadAt: row.dead_at?.toISOString() ?? null,
    processed: row.processed,
    failed: row.failed,
    attempts: row.attempts,
    createdAt: row.created_at.toISOString(),
    finishedAt: row.finished_at?.toISOString() ?? null,
    retryAt: row.retry_at?.toISOString() ?? null,
    fromAgent: row.user_id === null,
  };
}

export async function wake(
  accountId: string,
  runAt?: Date,
  previous?: Executor,
  signal: "prepare" | "wake" = "wake",
) {
  const executor = await activeRoute(prisma, accountId);
  if (
    !executor ||
    (previous &&
      (previous.generation !== executor.generation ||
        previous.driver !== executor.driver))
  )
    return;
  if (executor.driver === "bullmq")
    return sendBullSignal(accountId, executor.generation, runAt, signal);
  return container
    .resolve<IJobQueue>(DI_TOKENS.JobQueue)
    .enqueue(
      BULK_QUEUE,
      { accountId, generation: executor.generation },
      { key: `${executor.generation}-${accountId}`, runAt },
    );
}

const submissions = new BulkSubmissions(env.DATABASE_POOL_MAX);

export class PrismaBulkStore implements BulkStore {
  async submit(owner: Owner, command: Command): Promise<BulkOperationDTO> {
    const row = await submissions.run(() => this.persist(owner, command));
    if (!row.finished_at) {
      const initial =
        !row.prepared && !row.attempts && needsTagPreparation(command);
      await wake(
        owner.accountId,
        undefined,
        undefined,
        initial ? "prepare" : "wake",
      ).catch(() =>
        logger.warn(
          { accountId: owner.accountId, operationId: row.id },
          "bulk wake deferred",
        ),
      );
    }
    return summary(row);
  }

  private async persist(owner: Owner, command: Command) {
    const { accountId } = owner;
    const aiActionId = "aiActionId" in owner ? owner.aiActionId : undefined;
    const identity = identify(owner, command);
    const data = {
      ...identity,
      account_id: accountId,
      user_id: "userId" in owner ? owner.userId : null,
      agent_id: "agentId" in owner ? owner.agentId : null,
      token_id: "tokenId" in owner ? owner.tokenId : null,
      ai_action_id: aiActionId,
      requires_tags:
        command.type === "importContacts" && command.plan.labels.length > 0,
      ...describe(command),
      payload: command as unknown as Prisma.InputJsonValue,
    };
    const row = await prisma.$transaction(async (tx) => {
      const select = {
        ...summaryColumns,
        fingerprint: true,
        account_id: true,
        token_id: true,
        ai_action_id: true,
        requires_tags: true,
        agent_id: true,
      };
      const key = { account_id: accountId, intent: identity.intent };
      const previous = await tx.bulk_operation.findUnique({
        where: { account_id_intent: key },
        select,
      });
      const saved =
        previous ??
        (await tx.bulk_operation.upsert({
          where: { account_id_intent: key },
          create: {
            ...data,
            selection_version: await selectionVersion(tx, accountId, command),
          },
          update: { intent: key.intent },
          select,
        }));
      if (!(await allowed(tx, saved)))
        throw new ForbiddenError("Operation no longer permitted");
      if (saved.fingerprint !== identity.fingerprint)
        throw new ConflictError("Idempotency key used for another selection");
      return saved;
    });
    // The persisted cursor is the source of truth. The periodic sweep repairs
    // a crash or an unavailable queue between this commit and the wake-up.
    return row;
  }
  async get(owner: Owner, id: string) {
    const row = await prisma.bulk_operation.findFirst({
      where: {
        account_id: owner.accountId,
        ...("agentId" in owner
          ? { OR: [{ id }, { ai_action_id: id }] }
          : { id }),
        ...("agentId" in owner
          ? { agent_id: owner.agentId }
          : "tokenId" in owner
            ? { token_id: owner.tokenId }
            : { user_id: owner.userId }),
      },
      select: {
        ...summaryColumns,
        failures: true,
        payload: true,
        account_id: true,
        agent_id: true,
        token_id: true,
        ai_action_id: true,
        requires_tags: true,
      },
    });
    if (!row || !(await allowed(prisma, row)))
      throw new NotFoundError("Operation not found");
    if ("agentId" in owner && owner.readerFeatures) {
      const keys = owner.readerFeatures;
      if (
        !keys.includes(row.kind === "deal" ? "PIPELINE" : "CONTACTS") ||
        (row.action === "import" &&
          !keys.includes(
            row.kind === "deal" ? "CONTACTS" : "CONTACT_IMPORTS",
          )) ||
        ((row.requires_tags ||
          row.action === "tag" ||
          row.action === "untag") &&
          !keys.includes("TAGS"))
      )
        throw new ForbiddenError();
    }
    const report =
      row.finished_at && row.action === "import" && row.kind === "contact"
        ? (row.payload as Prisma.JsonObject)["report"]
        : undefined;
    return {
      ...summary(row),
      failures: row.failures as unknown as BulkFailure[],
      report,
    };
  }
}
