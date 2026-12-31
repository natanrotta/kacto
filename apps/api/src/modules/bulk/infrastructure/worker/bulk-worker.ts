import { env } from "@core/config";
import { startBulkRecovery } from "./bulk-recovery";
import { startBullSignals, type BulkSignal } from "./bulk-signals";
import { container } from "tsyringe";
import { allowed } from "@core/database/bulk-permission";
import { selectionVersion, targets } from "../repository/bulk-intent";
import { admit, type Executor } from "@core/database/bulk-capacity";
import { DI_TOKENS } from "@core/container/tokens";
import { prisma } from "@core/database/prisma/prisma-client";
import { withBulkItem } from "@core/database/transaction";
import type { JobWorkers } from "@core/provider/queue";
import type { bulk_operation, Prisma } from "@generated/prisma/client";
import {
  agentOrigin,
  type ChangeOrigin,
  userOrigin,
} from "@modules/activity/domain/value-object/actor";
import type { IAgentWorkGateway } from "@modules/ai-actions/domain/provider/agent-work-gateway.interface";
import {
  BulkContactsUseCase,
  ImportContactsUseCase,
} from "@modules/contacts/application/use-case/contacts";
import { BulkTemplateUseCase } from "@modules/custom-fields/application/use-case/records/bulk-template.use-case";
import { customTemplateChanged } from "@modules/custom-fields/domain/value-object/custom-field-errors";
import { BulkDealsUseCase } from "@modules/pipeline/application/use-case/deals/bulk-deals.use-case";
import { ImportDealsUseCase } from "@modules/pipeline/application/use-case/deals";
import { AppError } from "@shared/error";
import type { ILoggerProvider } from "@shared/provider";
import {
  BULK_QUEUE,
  bulkQueueOrder,
  wake,
} from "../repository/prisma-bulk-store";
import type { Command } from "../../application/bulk-operations";

const DELAYS = [5000, 15000, 60000];
const TURN_SIZE = 40;
const SWEEP = "crm-bulk-sweep";

class Rejected extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
function target(command: Command, index: number) {
  switch (command.type) {
    case "contacts":
      return command.input.contactIds[index]!;
    case "deals":
      return command.input.ids[index]!;
    case "importContacts":
      return String(
        command.plan.groups[index]?.indexes[0] ??
          command.plan.rejected[index - command.plan.groups.length]!.index,
      );
    default:
      return command.ids[index]!;
  }
}

/** Who the events of a record say did it. The records go one by one, so the
 *  operation's id is what tells them as one mass operation. */
function originOf(row: bulk_operation): ChangeOrigin {
  const batch = { batchId: row.id };
  if (row.agent_id)
    return {
      ...agentOrigin(row.agent_id),
      ...(row.ai_action_id ? { aiActionId: row.ai_action_id } : {}),
      ...batch,
    };
  // A token of the API is the account's, not of one of its users.
  if (!row.user_id) return { actor: null, source: "api", ...batch };
  return {
    ...userOrigin(
      row.user_id,
      row.action === "import" ? "import" : "dashboard",
    ),
    ...batch,
  };
}

// A refusal must roll back any preliminary changes too.
async function applyRecord(
  row: bulk_operation,
  command: Command,
  id: string,
  tx: Prisma.TransactionClient,
) {
  const { account_id: accountId, agent_id: agentId } = row;
  const origin = originOf(row);
  switch (command.type) {
    case "contacts": {
      const { affected } = await container
        .resolve(BulkContactsUseCase)
        .execute({ ...command.input, accountId, origin });
      if (command.input.action === "delete" && affected !== row.total)
        throw new Rejected("CONTACT_NOT_FOUND");
      return;
    }
    case "deals": {
      const result = await container
        .resolve(BulkDealsUseCase)
        .execute(accountId, command.pipelineId, origin, {
          ...command.input,
          ids: [id],
        });
      if (result.failed[0]) throw new Rejected(result.failed[0].code);
      return;
    }
    case "template": {
      const { kind, templateId, action, updatedAt } = command;
      if (updatedAt) {
        const matching = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM custom_field_template WHERE account_id=${accountId} AND id=${templateId} AND updated_at=${new Date(updatedAt)} AND deleted_at IS NULL FOR SHARE`;
        if (!matching.length) throw customTemplateChanged();
      }
      if (agentId && kind === "deal")
        await container
          .resolve<IAgentWorkGateway>(DI_TOKENS.AgentWorkGateway)
          .requireDeal(accountId, id, agentId);
      const result = await container
        .resolve(BulkTemplateUseCase)
        .execute({ accountId, kind, templateId, action, ids: [id], origin });
      if (result.failed[0]) throw new Rejected(result.failed[0].code);
      return;
    }
    case "importDeals": {
      const result = await container.resolve(ImportDealsUseCase).execute({
        accountId,
        origin,
        pipelineId: command.pipelineId,
        stageId: command.stageId,
        contactIds: [...command.ids].reverse(),
      });
      if (result.created !== row.total) throw new Rejected("CONTACT_NOT_FOUND");
      return;
    }
    case "importContacts": {
      const group = command.plan.groups[row.processed];
      if (!group)
        throw new Rejected(
          command.plan.rejected[row.processed - command.plan.groups.length]!
            .code,
        );
      const kept = await container
        .resolve(ImportContactsUseCase)
        .writeGroup(
          { accountId, source: agentId ? "MCP" : "API", origin },
          group,
          new Map(command.tags),
        );
      if (kept === null) command.report.created++;
      else command.report.updated++;
      const fields = [...new Set([...group.dropped, ...(kept ?? [])])].sort();
      if (fields.length)
        command.report.kept.push({ index: group.indexes[0]!, fields });

      return;
    }
  }
}

// Discard names, addresses and phone numbers as soon as the job ends.
function contactPayload(
  command: Extract<Command, { type: "importContacts" }>,
  done: boolean,
) {
  if (done) command.report.rejected.sort((a, b) => a.index - b.index);
  return (done
    ? { report: command.report }
    : command) as unknown as Prisma.InputJsonValue;
}

export function retryDelay(error: unknown, attempts: number) {
  if (
    error instanceof Rejected ||
    (error instanceof AppError &&
      error.statusCode < 500 &&
      error.statusCode !== 429)
  )
    return undefined;
  return DELAYS[attempts];
}

// The checkpoint is operational metadata only. No CRM writes, events or
// tag creation occur until the final transaction wins against cancellation.
function checkpoint(row: bulk_operation) {
  return {
    id: row.id,
    account_id: row.account_id,
    prepared: row.prepared,
    attempts: row.attempts,
    finished_at: null,
  };
}
async function prepare(
  tx: Prisma.TransactionClient,
  row: bulk_operation,
  command: Command,
  end: number,
) {
  const ids = targets(command).slice(row.prepared, end);
  if (!ids.length) return;
  const where = {
    account_id: row.account_id,
    id: { in: ids },
    deleted_at: null,
  };
  const deals =
    command.type === "deals" ||
    (command.type === "template" && command.kind === "deal");
  const count = deals
    ? await tx.deal.count({ where })
    : await tx.contact.count({ where });
  if (count !== ids.length)
    throw new Rejected(deals ? "DEAL_NOT_FOUND" : "CONTACT_NOT_FOUND");
}
async function finish(
  tx: Prisma.TransactionClient,
  row: bulk_operation,
  command: Command,
  onItem: (id: string) => void,
) {
  const accountId = row.account_id;
  if (
    row.selection_version !==
    (await selectionVersion(tx, accountId, command, true))
  )
    throw new Rejected("SELECTION_CHANGED");
  if (command.type === "importContacts") {
    const invalid = command.plan.rejected[0];
    if (invalid) {
      onItem(String(invalid.index));
      throw new Rejected(invalid.code);
    }
    const tags = await container
      .resolve(ImportContactsUseCase)
      .tagIdsByLabel(accountId, command.plan.labels);
    command.tags = [...tags];
    command.report.ignoredTags = command.plan.labels
      .filter((label) => !tags.has(label.toLowerCase()))
      .slice(0, 100);
  }
  const setBased =
    command.type === "contacts" || command.type === "importDeals";
  for (let i = 0; i < (setBased ? 1 : row.total); i++) {
    const id = target(command, i);
    onItem(id);
    await applyRecord({ ...row, processed: i }, command, id, tx);
  }
  const now = new Date();
  await tx.bulk_operation.update({
    where: checkpoint(row),
    data: {
      prepared: row.total,
      processed: row.total,
      finished_at: now,
      last_turn_at: now,
      retry_at: null,
      payload:
        command.type === "importContacts" ? contactPayload(command, true) : {},
      journal: { create: { attempt: row.attempts + 1, outcome: "committed" } },
    },
  });
}
async function recordFailure(row: bulk_operation, id: string, error: unknown) {
  const delay = retryDelay(error, row.attempts);
  const terminal = delay === undefined;
  const code =
    error instanceof Rejected || error instanceof AppError
      ? error.code
      : "INTERNAL_ERROR";
  const dead =
    terminal &&
    !(error instanceof Rejected) &&
    (!(error instanceof AppError) ||
      error.statusCode >= 500 ||
      error.statusCode === 429);
  const next = terminal ? null : new Date(Date.now() + delay);
  const command = row.payload as unknown as Command;
  const report =
    command.type === "importContacts"
      ? {
          created: 0,
          updated: 0,
          kept: [],
          ignoredTags: [],
          rejected: command.plan.rejected,
        }
      : undefined;
  await prisma.$transaction(async (tx) => {
    const updated = await tx.bulk_operation.updateMany({
      where: checkpoint(row),
      data: {
        retry_at: next,
        last_turn_at: new Date(),
        ...(terminal
          ? {
              processed: row.total,
              failed: row.total,
              finished_at: new Date(),
              dead_at: dead ? new Date() : null,
              failures: [{ id, code, count: row.total }],
              payload: report
                ? ({ report } as unknown as Prisma.InputJsonValue)
                : {},
            }
          : { attempts: { increment: 1 } }),
      },
    });
    if (!updated.count) return;
    await tx.bulk_attempt.create({
      data: {
        account_id: row.account_id,
        operation_id: row.id,
        attempt: row.attempts + 1,
        outcome: dead ? "dead" : terminal ? "rejected" : "retry",
        reason: code,
      },
    });
  });
  return { next, dead, code };
}

export async function processTurn(
  accountId: string,
  logger: Pick<ILoggerProvider, "error">,
  executor?: Executor,
) {
  const row = await prisma.bulk_operation.findFirst({
    where: { account_id: accountId, finished_at: null },
    orderBy: bulkQueueOrder,
  });
  if (!row) return;
  if (row.retry_at && row.retry_at.getTime() > Date.now())
    return wake(accountId, row.retry_at);
  const command = row.payload as unknown as Command;
  // Tag changes validate a set of ids and finish with a single write. Bound
  // the number of large-payload wake-ups without changing the cancellation lock.
  const stride =
    command.type === "contacts" &&
    command.input.action !== "delete" &&
    row.total > 200
      ? 200
      : TURN_SIZE;
  const end = Math.min(row.prepared + stride, row.total);
  let id = target(command, row.prepared);
  let progressed: boolean;
  try {
    progressed = await withBulkItem(async (tx) => {
      if (!(await admit(tx, accountId, executor))) return false;
      // A no-op CAS takes the row lock. Cancellation can win up to this point.
      const lock = await tx.bulk_operation.updateMany({
        where: checkpoint(row),
        data: { last_turn_at: new Date() },
      });
      if (!lock.count) return false;
      if (!(await allowed(tx, row))) throw new Rejected("FORBIDDEN");
      await prepare(tx, row, command, end);
      if (end < row.total) {
        await tx.bulk_operation.update({
          where: checkpoint(row),
          data: { prepared: end, retry_at: null },
        });
      } else {
        await finish(tx, row, command, (value) => {
          id = value;
        });
      }
      return true;
    });
  } catch (error) {
    // A commit with an uncertain response has already closed the protocol.
    // The comparison inside recordFailure cannot reopen it or schedule a replay.
    const { next, dead, code } = await recordFailure(row, id, error);
    if (dead)
      logger.error({ operationId: row.id, code }, "bulk retries exhausted");
    return wake(accountId, next ?? undefined);
  }
  if (progressed) await wake(accountId);
  else if (executor) {
    // A full P3 lane costs no delivery attempt. Yield to other accounts.
    const current = await prisma.bulk_executor.findUnique({ where: { id: 1 } });
    if (
      current?.generation === executor.generation &&
      current.driver === executor.driver &&
      current.slots > 0 &&
      !current.pressure
    )
      await wake(
        accountId,
        new Date(Date.now() + 250 + Math.floor(Math.random() * 250)),
      );
  }
}

export async function startBulkJobs(
  workers: JobWorkers,
  logger: Pick<ILoggerProvider, "error">,
) {
  await workers.work<BulkSignal>(
    BULK_QUEUE,
    { concurrency: 4 },
    ({ accountId, generation }) =>
      processTurn(accountId, logger, { driver: "pg-boss", generation }),
  );
  await workers.work(SWEEP, { concurrency: 1 }, async () => {
    let after: string | undefined;
    const size = 100;
    for (;;) {
      const accounts = await prisma.bulk_operation.groupBy({
        by: ["account_id"],
        where: {
          finished_at: null,
          ...(after && { account_id: { gt: after } }),
        },
        orderBy: { account_id: "asc" },
        take: size,
      });
      for (let index = 0; index < accounts.length; index += 10) {
        await Promise.all(
          accounts
            .slice(index, index + 10)
            .map(({ account_id }) => wake(account_id)),
        );
      }
      if (accounts.length < size) break;
      after = accounts.at(-1)!.account_id;
    }
    await prisma.bulk_operation.deleteMany({
      limit: 500,
      where: { finished_at: { lt: new Date(Date.now() - 30 * 86400000) } },
    });
  });
  await workers.schedule(SWEEP, "* * * * *");
  const closeSignals = env.BULK_REDIS_URL
    ? startBullSignals(
        env.BULK_REDIS_URL,
        (id, executor) => processTurn(id, logger, executor),
        logger,
      )
    : undefined;
  const closeRecovery = startBulkRecovery(logger);
  return async () => {
    await closeRecovery();
    await closeSignals?.();
  };
}
