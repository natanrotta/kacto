import { recordRouting } from "@core/database/reserve-operation";
import { currentOperation } from "@modules/ai-actions/infrastructure/repository/operation-revision";
import { ConflictError } from "@shared/error";
import { injectable } from "tsyringe";
import {
  type AccountEventType,
  normalizeSeatFeatures,
  type PlatformFeature,
} from "@kacto/shared-types";
import { gatherAgentWork } from "@core/database/gather-agent-work";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type {
  AccountEventBatch,
  AccountFanOut,
  BatchCount,
  BatchReading,
  ContactHolder,
  IAccountEventRelayRepository,
} from "@modules/webhooks/domain/repository/account-event-relay-repository.interface";

@injectable()
export class PrismaAccountEventRelayRepository implements IAccountEventRelayRepository {
  async pending(limit: number, after?: string): Promise<string[]> {
    try {
      const rows = await prisma.$queryRaw<{ account_id: string }[]>`
        SELECT account_id FROM account_event WHERE seq IS NULL AND account_id > ${after ?? ""}
        UNION
        SELECT account_id FROM account_event_batch WHERE account_id > ${after ?? ""} AND due_at <= ${new Date()} AND crm_batch_ready(account_id,batch_id)
        ORDER BY account_id LIMIT ${limit}`;
      return rows.map((row) => row.account_id);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async listBatches(
    accountId: string,
    joining: string[],
  ): Promise<AccountEventBatch[]> {
    try {
      // Include every batch touched by this page, but only a bounded number
      // of independent batches. Pending siblings alone defer a quiet batch.
      const rows = await prisma.$queryRaw<
        { batch_id: string; from_seq: number; last_seq: number; due_at: Date }[]
      >`
       SELECT batch_id,from_seq,last_seq,due_at FROM account_event_batch
       WHERE account_id=${accountId} AND batch_id=ANY(${joining}::text[])
       UNION ALL
       (SELECT b.batch_id,b.from_seq,b.last_seq,b.due_at FROM account_event_batch b
        WHERE b.account_id=${accountId} AND NOT(b.batch_id=ANY(${joining}::text[]))
        AND crm_batch_ready(b.account_id,b.batch_id)
        ORDER BY b.due_at,b.batch_id LIMIT 11)`;
      return rows.map((row) => ({
        batchId: row.batch_id,
        fromSeq: row.from_seq,
        lastSeq: row.last_seq,
        dueAt: row.due_at,
      }));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async countBatch(
    accountId: string,
    { batchId, fromSeq, lastSeq }: AccountEventBatch,
    { since, types, channels }: BatchReading,
  ): Promise<BatchCount[]> {
    try {
      const rows = await prisma.account_event.groupBy({
        by: ["type", "pipeline_id"],
        where: {
          account_id: accountId,
          batch_id: batchId,
          AND: [{ OR: [{ disposition: "batch" }, { disposition: null }] }],
          seq: { gte: fromSeq, lte: lastSeq },
          occurred_at: { gte: since },
          type: { in: [...types] },
          OR: [
            { type: { not: { startsWith: "chat." } } },
            ...channels.map((channel) => ({
              payload: { path: ["channel"], equals: channel },
            })),
          ],
        },
        _count: { _all: true },
      });
      return rows.map((row) => ({
        type: row.type as AccountEventType,
        pipelineId: row.pipeline_id,
        count: row._count._all,
      }));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async activeModules(accountId: string): Promise<PlatformFeature[]> {
    try {
      const rows = await prisma.account_feature.findMany({
        where: { account_id: accountId },
        select: { key: true },
      });
      return normalizeSeatFeatures(rows.map(({ key }) => key));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async holdersOf(
    accountId: string,
    contactIds: string[],
  ): Promise<ContactHolder[]> {
    if (contactIds.length === 0) return [];
    try {
      const rows = await prisma.$queryRaw<
        {
          contact_id: string;
          agent_id: string | null;
          is_free: boolean;
          pipeline_id: string | null;
          device_id: string | null;
        }[]
      >`
        SELECT contact_id, assignee_agent_id AS agent_id, pipeline_id,
          NULL AS device_id,
          num_nonnulls(assignee_agent_id, assignee_user_id) = 0 AS is_free
        FROM deal
        WHERE deleted_at IS NULL AND account_id = ${accountId} AND status = 'OPEN'
          AND contact_id = ANY(${contactIds}::text[])
        UNION ALL
        SELECT h.contact_id, h.assignee_agent_id, NULL, h.device_id,
          num_nonnulls(h.assignee_agent_id, h.assignee_user_id) = 0
        FROM chat h JOIN contact c ON c.id = h.contact_id
        WHERE h.account_id = ${accountId}
          AND h.contact_id = ANY(${contactIds}::text[])
          AND (h.deleted_at IS NULL OR h.deleted_at >= c.deleted_at)`;
      return rows.map((row) => ({
        contactId: row.contact_id,
        agentId: row.agent_id,
        isFree: row.is_free,
        pipelineId: row.pipeline_id,
        deviceId: row.device_id,
      }));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async askersOf(
    accountId: string,
    aiActionIds: string[],
  ): Promise<Map<string, string>> {
    if (aiActionIds.length === 0) return new Map();
    try {
      const rows = await prisma.ai_action.findMany({
        where: { account_id: accountId, id: { in: aiActionIds } },
        select: { id: true, agent_id: true },
      });
      return new Map(rows.map((row) => [row.id, row.agent_id]));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async transferTrails(accountId: string, actionIds: string[]) {
    const trails = new Map<string, string[]>();
    if (!actionIds.length) return trails;
    // Follow only the work that caused this move, never another deal of the contact.
    const rows = await prisma.$queryRaw<
      {
        action_id: string;
        detail: import("@kacto/shared-types").OperationDecision;
      }[]
    >`
      SELECT DISTINCT ON (a.id) a.id AS action_id, d.detail
      FROM ai_action a JOIN agent_work_event w ON w.work_id=a.work_id
      JOIN account_event e ON e.id=w.event_id AND e.account_id=a.account_id AND e.deal_id=a.deal_id
      JOIN operation_decision d ON d.event_id=e.id AND d.account_id=a.account_id
      WHERE a.account_id=${accountId} AND a.id=ANY(${actionIds}::text[]) AND e.type='deal.stage_moved'
      ORDER BY a.id, e.seq DESC`;
    for (const { action_id, detail } of rows) {
      const { agentTrail = [], authorAgentId } = detail.context;
      if (authorAgentId)
        trails.set(action_id, [...new Set([...agentTrail, authorAgentId])]);
    }
    return trails;
  }
  async routingConfig(accountId: string) {
    return (await currentOperation(accountId)).config;
  }
  async fanOut({
    routing,
    accountId,
    fromSeq,
    eventIds,
    dispositions,
    deliveries,
    works,
    open,
    closed,
  }: AccountFanOut): Promise<boolean> {
    try {
      return await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          INSERT INTO account_event_stream (account_id, last_seq)
          VALUES (${accountId}, 0) ON CONFLICT DO NOTHING`;
        const { count } = await tx.account_event_stream.updateMany({
          where: { account_id: accountId, last_seq: fromSeq },
          data: { last_seq: fromSeq + eventIds.length },
        });
        if (count === 0) return false;

        if (eventIds.length > 0) {
          const numbered = await tx.$executeRaw`
            UPDATE account_event e SET seq = ${fromSeq}::int + n.place::int,
              published_at=${new Date()}, disposition=n.disposition
            FROM unnest(${eventIds}::text[],${dispositions}::text[]) WITH ORDINALITY AS n(id, disposition, place)
            WHERE e.id = n.id AND e.account_id = ${accountId} AND e.seq IS NULL`;
          // Both the primary key and the per-stream sequence are unique.
          if (numbered !== eventIds.length)
            throw new ConflictError(
              "Event selection changed before publication",
            );
        }
        if (deliveries.length > 0) {
          await tx.webhook_delivery.createMany({
            data: deliveries.map(({ webhookId, event, eventType, seq }) => ({
              account_webhook_id: webhookId,
              event_id: event.eventId,
              event_seq: seq,
              event_type: eventType,
              payload: JSON.stringify(event),
            })),
            skipDuplicates: true,
          });
        }
        if (routing?.decisions.length) {
          await tx.$queryRaw`SELECT id FROM account WHERE id=${accountId} FOR SHARE`;
          if (
            (await currentOperation(accountId, tx)).config.revision !==
            routing.config.revision
          )
            throw new ConflictError("Operation changed during routing");
          works = await recordRouting(tx, accountId, routing, works);
        }
        await gatherAgentWork(
          tx,
          accountId,
          works.map(({ subject, ...work }) => ({
            ...work,
            subjectType: subject.type,
            subjectId: subject.id,
          })),
        );
        const sealed = open.length
          ? new Set(
              (
                await tx.$queryRaw<{ batch_id: string }[]>`
        SELECT batch_id FROM crm_batch_receipt WHERE account_id=${accountId} AND batch_id=ANY(${open.map((b) => b.batchId)}::text[])`
              ).map((b) => b.batch_id),
            )
          : new Set<string>();
        for (const batch of open) {
          const data = {
            from_seq: batch.fromSeq,
            last_seq: batch.lastSeq,
            due_at: sealed.has(batch.batchId) ? new Date(0) : batch.dueAt,
          };
          const key = { account_id: accountId, batch_id: batch.batchId };
          await tx.account_event_batch.upsert({
            where: { account_id_batch_id: key },
            create: { ...key, ...data },
            update: data,
          });
        }
        if (closed.length > 0) {
          await tx.$executeRaw`UPDATE account_event e SET batch_event_id=b.batch_id||':'||b.last_seq
            FROM account_event_batch b WHERE b.account_id=${accountId} AND e.account_id=b.account_id
            AND e.batch_id=b.batch_id AND b.batch_id=ANY(${closed}::text[]) AND e.disposition='batch'
            AND e.seq BETWEEN b.from_seq AND b.last_seq`;
          const removed = await tx.$executeRaw`DELETE FROM account_event_batch b
            WHERE b.account_id=${accountId} AND b.batch_id=ANY(${closed}::text[])
            AND crm_batch_ready(b.account_id,b.batch_id)`;
          if (removed !== closed.length)
            throw new ConflictError("Batch changed before closure");
        }
        return true;
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
