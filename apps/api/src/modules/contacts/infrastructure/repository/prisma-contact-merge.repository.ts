import { heldMessages, recoverHeld } from "./inbound-review";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { createHash } from "node:crypto";
import { injectable } from "tsyringe";
import {
  channelsFor,
  effectiveFeatures,
  type ContactPairDTO,
  type ConfirmContactMergeDTO,
  type ContactMergePreviewDTO,
  type MergePersonDTO,
  type MergeBlockReason,
} from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { retryDeadlock } from "@core/database/transaction";
import type { Prisma } from "@generated/prisma/client";
import { ConflictError, NotFoundError, ForbiddenError } from "@shared/error";
import type {
  IContactMergeRepository,
  MergeActor,
} from "../../domain/repository/contact-merge-repository.interface";

type Tx = Prisma.TransactionClient;
function blocked(reason: MergeBlockReason): never {
  throw new ConflictError("Contact merge blocked", { reason });
}

async function permissions(tx: Tx, { accountId, userId }: MergeActor) {
  const member = await tx.account_membership.findFirst({
    where: {
      account_id: accountId,
      user_id: userId,
      deleted_at: null,
      account: { deleted_at: null },
      user: { deleted_at: null, status: "ACTIVE" },
    },
    select: {
      role: true,
      features: { select: { key: true } },
      account: { select: { features: { select: { key: true } } } },
    },
  });
  if (!member) throw new ForbiddenError();
  const keys = effectiveFeatures({
    account: member.account.features.map((f) => f.key),
    role: member.role,
    membership: member.features.map((f) => f.key),
  });
  if (!keys.includes("CONTACTS")) throw new ForbiddenError();
  return keys;
}

async function review(
  tx: Tx,
  { accountId, userId }: MergeActor,
  { primary, secondary }: ContactPairDTO,
) {
  const keys = await permissions(tx, { accountId, userId });
  const ids = [primary, secondary];
  const chats = await tx.$queryRaw<
    {
      id: string;
      device: string;
      type: string;
      version: string;
      active: boolean;
      closed: boolean;
    }[]
  >`SELECT id,device_id AS device,type::text,xmin::text AS version,deleted_at IS NULL AS active, service_closed AS closed FROM chat
 WHERE account_id=${accountId} AND contact_id=ANY(${ids}::text[]) ORDER BY id FOR UPDATE`;
  const persons = await tx.$queryRaw<
    (MergePersonDTO & { version: string })[]
  >`SELECT c.id,c.name,c.email,p.e164 AS phone,c.xmin::text AS version FROM contact c
 LEFT JOIN phone p ON p.account_id=c.account_id AND p.id=c.phone_id
 WHERE c.account_id=${accountId} AND c.id=ANY(${ids}::text[]) AND c.deleted_at IS NULL ORDER BY c.id FOR UPDATE OF c`;
  if (persons.length !== 2) throw new NotFoundError("Unavailable contact");
  const deals = await tx.$queryRaw<
    { id: string; version: string }[]
  >`SELECT id,xmin::text AS version FROM deal WHERE account_id=${accountId} AND contact_id=ANY(${ids}::text[]) ORDER BY id FOR UPDATE`;
  const permitted = new Set<string>(channelsFor(keys));
  if (
    (chats.length &&
      (!keys.includes("INBOX") || chats.some((c) => !permitted.has(c.type)))) ||
    (deals.length && !keys.includes("PIPELINE"))
  )
    throw new ForbiddenError();
  const [busy] = await tx.$queryRaw<
    { pending: boolean; campaigns: boolean; tags: boolean }[]
  >`SELECT
  EXISTS(SELECT FROM scheduled_message WHERE account_id=${accountId} AND chat_id=ANY(${chats.map((c) => c.id)}::text[]) AND status='SCHEDULED') OR
  EXISTS(SELECT FROM message WHERE account_id=${accountId} AND chat_id=ANY(${chats.map((c) => c.id)}::text[]) AND type='OUTBOUND' AND status IN ('PENDING','SENDING','UNCERTAIN')) OR
  EXISTS(SELECT FROM email_campaign_recipient WHERE account_id=${accountId} AND contact_id=ANY(${ids}::text[]) AND status IN ('QUEUED','SENDING')) AS pending,
  EXISTS(SELECT FROM email_campaign_recipient WHERE account_id=${accountId} AND contact_id=ANY(${ids}::text[])) AS campaigns,
  EXISTS(SELECT FROM contact_tag WHERE account_id=${accountId} AND contact_id=ANY(${ids}::text[])) AS tags`;
  if (
    (busy?.campaigns && !keys.includes("EMAIL_MARKETING")) ||
    (busy?.tags && !keys.includes("TAGS"))
  )
    throw new ForbiddenError();
  if (busy?.pending) blocked("pending");
  const live = chats.filter((c) => c.active);
  const devices = new Set(live.map((c) => c.device));
  const joinedChats = live.length - devices.size;
  if (joinedChats) {
    if (
      live.some(
        (c) =>
          !c.closed && live.some((o) => o.id !== c.id && o.device === c.device),
      )
    )
      blocked("openChats");
    if (
      persons[0]?.phone &&
      persons[1]?.phone &&
      persons[0].phone !== persons[1].phone
    )
      blocked("differentIdentities");
  }
  const fields = await tx.$queryRaw<
    {
      id: string;
      label: string;
      owner: string;
      value: string;
      version: string;
    }[]
  >`SELECT f.id,f.label,v.contact_id AS owner,v.value::text,v.xmin::text AS version FROM contact_custom_value v JOIN custom_field f ON f.id=v.field_id AND f.account_id=v.account_id JOIN custom_field_template t ON t.account_id=f.account_id AND t.id=f.template_id
 WHERE v.account_id=${accountId} AND v.contact_id=ANY(${ids}::text[]) AND f.deleted_at IS NULL AND t.deleted_at IS NULL ORDER BY f.id,v.contact_id FOR UPDATE OF v`;
  const links =
    await tx.$queryRaw`SELECT contact_id,tag_id FROM contact_tag WHERE account_id=${accountId} AND contact_id=ANY(${ids}::text[]) ORDER BY contact_id,tag_id FOR UPDATE`;
  const identities = await tx.$queryRaw<
    {
      id: string;
      version: string;
      owner: string;
      kind: string;
      scope: string;
    }[]
  >`SELECT id,xmin::text version,contact_id AS owner,identifier_type::text AS kind,scope FROM messaging_identity
      WHERE account_id=${accountId} AND contact_id=ANY(${ids}::text[]) ORDER BY id FOR UPDATE`;
  if (
    identities.some(
      (i) =>
        ["BSUID", "LID", "IGSID"].includes(i.kind) &&
        identities.some(
          (o) =>
            o.owner !== i.owner && o.kind === i.kind && o.scope === i.scope,
        ),
    )
  )
    blocked("differentIdentities");
  const held = live.length
    ? await heldMessages(tx, accountId, ids, channelsFor(keys), true)
    : [];
  const conflicts = fields
    .filter((f) => f.owner === primary)
    .flatMap((f) => {
      const other = fields.find((o) => o.owner === secondary && o.id === f.id);
      if (!other || other.value === f.value) return [];
      return [
        { id: f.id, label: f.label, primary: f.value, secondary: other.value },
      ];
    });
  const revision = createHash("sha256")
    .update(
      JSON.stringify([
        accountId,
        userId,
        ids,
        persons,
        chats,
        deals,
        fields,
        links,
        identities,
        held,
      ]),
    )
    .digest("hex");
  const plan: ContactMergePreviewDTO = {
    primary,
    secondary,
    revision,
    people: ids.map((id) => {
      const p = persons.find((r) => r.id === id)!;
      return { id, name: p.name, email: p.email, phone: p.phone };
    }),
    chats: chats.length,
    joinedChats,
    heldMessages: held.length,
    ...(held[0] && held[0].pendingCount > held.length
      ? { remainingMessages: held[0].pendingCount - held.length }
      : {}),
    deals: deals.length,
    conflicts,
  };
  return { plan, held };
}
@injectable()
export class PrismaContactMergeRepository implements IContactMergeRepository {
  preview(actor: MergeActor, pair: ContactPairDTO) {
    return retryDeadlock(() =>
      prisma.$transaction(async (tx) => (await review(tx, actor, pair)).plan),
    ).catch((error: unknown) => {
      throw mapPrismaError(error);
    });
  }
  async confirm(actor: MergeActor, command: ConfirmContactMergeDTO) {
    const { accountId, userId } = actor;
    const { primary, secondary, revision, useSecondary } = command;
    await retryDeadlock(() =>
      prisma.$transaction(
        async (tx) => {
          const { plan, held } = await review(tx, actor, command);
          if (
            plan.revision !== revision ||
            useSecondary.some((id) => !plan.conflicts.some((f) => f.id === id))
          )
            throw new ConflictError("New preview required");
          const preferred = plan.people[0]!,
            other = plan.people[1]!;
          if (useSecondary.length)
            await tx.$executeRaw`UPDATE contact_custom_value a SET value=b.value,updated_at=now() FROM contact_custom_value b WHERE a.account_id=${accountId} AND b.account_id=a.account_id AND a.contact_id=${primary} AND b.contact_id=${secondary} AND b.field_id=a.field_id AND a.field_id=ANY(${useSecondary}::text[])`;
          await tx.$executeRaw`SELECT merge_contacts(${secondary},${primary},NULL)`;
          await tx.$executeRaw`UPDATE contact_merge SET actor_user_id=${userId},revision=${revision} WHERE account_id=${accountId} AND from_contact_id=${secondary} AND into_contact_id=${primary} AND kind='MERGE'`;
          await tx.$executeRaw`UPDATE contact SET name=${preferred.name}, name_source='USER' WHERE account_id=${accountId} AND id=${primary}`;
          for (const kind of ["email", "phone"] as const)
            if (
              preferred[kind] &&
              other[kind] &&
              preferred[kind] !== other[kind]
            )
              await tx.$executeRaw`INSERT INTO contact_secondary_identity(account_id,contact_id,kind,value) VALUES(${accountId},${primary},${kind},${other[kind]})`;
          if (held.length) await recoverHeld(tx, accountId, primary, held);
        },
        { isolationLevel: "Serializable", timeout: 15000 },
      ),
    ).catch((error: unknown) => {
      throw mapPrismaError(error);
    });
  }

  async recover(actor: MergeActor, id: string) {
    const { accountId } = actor;
    return retryDeadlock(() =>
      prisma.$transaction(
        async (tx) => {
          const keys = await permissions(tx, actor);
          if (!keys.includes("INBOX")) throw new ForbiddenError();
          const contact = await tx.contact.findFirst({
            where: { id, account_id: accountId, deleted_at: null },
            select: { id: true },
          });
          if (!contact) throw new NotFoundError("Unavailable contact");
          const rows = await heldMessages(
            tx,
            accountId,
            [id],
            channelsFor(keys),
            true,
          );
          const ready = rows.filter((row) => row.ready);
          await recoverHeld(tx, accountId, id, ready);
          return ready.length;
        },
        { isolationLevel: "Serializable", timeout: 15000 },
      ),
    ).catch((error: unknown) => {
      throw mapPrismaError(error);
    });
  }
}
