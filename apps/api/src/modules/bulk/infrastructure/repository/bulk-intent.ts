import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@generated/prisma/client";
import { ValidationError } from "@shared/error";
import {
  describe,
  type Owner,
  type Command,
} from "../../application/bulk-operations";

function digest(value: unknown) {
  return createHash("sha256")
    .update(
      JSON.stringify(value, (_, v: unknown) => {
        if (!v || typeof v !== "object" || Array.isArray(v)) return v;
        return Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        );
      }),
    )
    .digest("hex");
}
export function identify(owner: Owner, command: Command) {
  const actor =
    "userId" in owner
      ? ["dashboard", owner.userId]
      : "tokenId" in owner
        ? ["api", owner.tokenId]
        : ["agent", owner.agentId];
  const key =
    ("aiActionId" in owner ? owner.aiActionId : undefined) ??
    owner.requestKey ??
    randomUUID();
  if (!/^[!-~]{1,200}$/.test(key))
    throw new ValidationError("Invalid Idempotency-Key");
  const { kind, action } = describe(command);
  return {
    intent: digest([owner.accountId, ...actor, kind, action, key]),
    fingerprint: digest(command),
  };
}
export const TAG_TURN_SIZE = 200;

export function needsTagPreparation(command: Command) {
  return (
    command.type === "contacts" &&
    command.input.action !== "delete" &&
    command.input.contactIds.length > TAG_TURN_SIZE
  );
}

export function targets(command: Command) {
  switch (command.type) {
    case "contacts":
      return command.input.contactIds;
    case "deals":
      return command.input.ids;
    case "template":
    case "importDeals":
      return command.ids;
    case "importContacts":
      return [];
  }
}
/** Only the selected rows, in stable order, with parent locks held until
 * commit. A new version cannot inherit a previously authorized operation. */
export async function selectionVersion(
  tx: Prisma.TransactionClient,
  accountId: string,
  command: Command,
  lock = false,
  previous?: string | null,
) {
  const ids = targets(command);
  if (!ids.length) return null;
  // Keep legacy cursors readable until drained. For new tag selections
  // return one 32-byte digest instead of transferring up to a thousand
  // row versions twice. The ordered subquery locks exactly those contacts.
  if (
    command.type === "contacts" &&
    command.input.action !== "delete" &&
    (!lock || previous?.startsWith("v2:"))
  ) {
    const [result] = await tx.$queryRaw<{ version: string }[]>`
      SELECT encode(sha256(convert_to(coalesce(json_agg(selected ORDER BY id)::text,'[]'),'UTF8')),'hex') AS version
      FROM (SELECT id, updated_at FROM contact
            WHERE account_id=${accountId} AND id=ANY(${ids}::text[]) AND deleted_at IS NULL
            ORDER BY id ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}) AS selected`;
    if (!result) throw new Error("Missing version");
    return "v2:" + result.version;
  }
  const deal =
    command.type === "deals" ||
    (command.type === "template" && command.kind === "deal");
  const table = deal ? Prisma.sql`deal` : Prisma.sql`contact`;
  const pipelineId = "pipelineId" in command ? command.pipelineId : null;
  const templateId = command.type === "template" ? command.templateId : null;
  const parentLock = lock ? Prisma.sql`FOR SHARE` : Prisma.empty;
  const destination = pipelineId
    ? await tx.$queryRaw`SELECT id,updated_at FROM pipeline WHERE id=${pipelineId} AND account_id=${accountId} AND deleted_at IS NULL ${parentLock}`
    : null;
  const template = templateId
    ? await tx.$queryRaw`SELECT id,updated_at FROM custom_field_template WHERE id=${templateId} AND account_id=${accountId} AND deleted_at IS NULL ${parentLock}`
    : null;
  const rows = await tx.$queryRaw<{ id: string; version: string }[]>`
   SELECT id,updated_at::text AS version FROM ${table}
   WHERE account_id=${accountId} AND id=ANY(${ids}::text[]) AND deleted_at IS NULL
   ORDER BY id ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
  const impact: unknown[] = [];
  if (command.type === "contacts" && command.input.action === "delete") {
    // Adding a deal/chat takes a parent key lock. Hold it until the deletion
    // completes, and compare every still-live dependent with the preview.
    for (const child of [Prisma.sql`chat`, Prisma.sql`deal`]) {
      const linked = await tx.$queryRaw<{ id: string; version: string }[]>`
        SELECT id,contact_id,updated_at::text AS version FROM ${child}
        WHERE account_id=${accountId} AND contact_id=ANY(${ids}::text[]) AND deleted_at IS NULL
        ORDER BY id LIMIT 5001 ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
      if (linked.length > 5000)
        throw new ValidationError("Dependent selection requires review");
      impact.push(linked);
    }
  }
  return digest([rows, destination, template, impact]);
}
