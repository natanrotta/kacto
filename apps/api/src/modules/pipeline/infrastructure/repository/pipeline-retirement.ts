import { createHash } from "node:crypto";
import { Prisma } from "@generated/prisma/client";
import { MAX_BULK_RECORDS } from "@kacto/shared-types";
import { positionsBetween } from "@modules/pipeline/domain/value-object/deal-position";
import { pipelineNotFound } from "@modules/pipeline/domain/value-object/pipeline-errors";
import {
  appendAccountEvents,
  assigneeTargetOf,
} from "@core/database/append-account-event";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import { ConflictError, ValidationError } from "@shared/error";

type Tx = Prisma.TransactionClient;
type Deal = {
  id: string;
  stamp: string;
  contact_id: string;
  stage_id: string;
  name: string;
  open: boolean;
  assignee_user_id: string | null;
  assignee_agent_id: string | null;
};

export async function retirement(
  tx: Tx,
  account: string,
  id: string,
  lock = false,
) {
  const rows = await tx.$queryRaw<Deal[]>(Prisma.sql`
  SELECT d.id,d.xmin::text stamp,d.contact_id,d.stage_id,s.name,d.status='OPEN' AS open,d.assignee_user_id,d.assignee_agent_id
  FROM deal d JOIN pipeline_stage s ON s.account_id=d.account_id AND s.id=d.stage_id
  WHERE d.pipeline_id=${id} AND d.account_id=${account} AND d.deleted_at IS NULL
  ORDER BY d.id LIMIT ${MAX_BULK_RECORDS + 1} ${lock ? Prisma.sql`FOR UPDATE OF d` : Prisma.empty}`);
  if (rows.length > MAX_BULK_RECORDS)
    throw new ValidationError(
      "You can process up to 1000 records per operation.",
    );
  const open = rows.filter((d) => d.open).length;
  const revision = createHash("sha256")
    .update(JSON.stringify([account, id, rows]))
    .digest("hex");
  return { rows, preview: { open, closed: rows.length - open, revision } };
}
export async function transfer(
  tx: Tx,
  accountId: string,
  source: string,
  destination: string,
  rows: Deal[],
  origin: ChangeOrigin,
) {
  if (source === destination) throw new ConflictError("Invalid destination");
  const stages = await tx.pipeline_stage.findMany({
    where: {
      account_id: accountId,
      pipeline_id: destination,
      deleted_at: null,
      kind: { in: ["ENTRY", "EXIT"] },
    },
    take: 2,
    select: { id: true, name: true, kind: true },
  });
  if (stages.length !== 2) throw pipelineNotFound();
  for (const stage of stages) {
    const group = rows.filter((d) => d.open === (stage.kind === "ENTRY"));
    if (!group.length) continue;
    const tail = await tx.deal.findFirst({
      where: { account_id: accountId, stage_id: stage.id },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const changed =
      await tx.$executeRaw`UPDATE deal d SET pipeline_id=${destination},stage_id=${stage.id},reopen_stage_id=NULL,stage_entered_at=now(),updated_at=now(),position=m.position
   FROM unnest(${group.map((r) => r.id)}::text[],${positionsBetween(tail?.position ?? null, null, group.length)}::text[]) m(id,position)
   WHERE d.id=m.id AND d.account_id=${accountId} AND d.pipeline_id=${source} AND d.deleted_at IS NULL`;
    if (changed !== group.length) throw new ConflictError("Deals changed");
    await appendAccountEvents(
      tx,
      group.map((d) => ({
        accountId,
        type: "deal.stage_moved",
        dealId: d.id,
        pipelineId: destination,
        contactId: d.contact_id,
        assignee: assigneeTargetOf(d),
        origin,
        payload: {
          fromStageId: d.stage_id,
          fromStageName: d.name,
          toStageId: stage.id,
          toStageName: stage.name,
        },
      })),
    );
  }
}
