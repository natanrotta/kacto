import { randomUUID } from "node:crypto";
import { z } from "zod";
import { STORED_MESSAGE_TYPES, type DeviceType } from "@kacto/shared-types";
import { existingInbound } from "@core/database/chat-contact";
import { recordChatActivity } from "@core/database/chat-activity";
import { appendDeviceEvent } from "@core/database/append-device-event";
import { Prisma } from "@generated/prisma/client";
import { isSamePhone } from "@shared/util/phone-forms";
import { ConflictError } from "@shared/error";

type Tx = Prisma.TransactionClient;
type Review = {
  device: string;
  external: string;
  version: string;
  ready: boolean;
  readyCount: number;
  pendingCount: number;
  jid: string | null;
  digits: string;
  channel: "WHATSAPP" | "WHATSAPP_OFFICIAL";
  at: Date;
};

const inboundType = z
  .enum(STORED_MESSAGE_TYPES)
  .exclude(["note", "event", "deal_event"]);

// Only the two original WhatsApp delivery formats carry a strong key and
// a phone. Never return the private envelope or its addresses to the client.
// A pair must explain BOTH sides of the conflict. With one contact, require
// an explicit, subsequent merge before releasing anything already joined.
export async function heldMessages(
  tx: Tx,
  accountId: string,
  ids: string[],
  channels: readonly DeviceType[],
  lock = false,
) {
  if (!channels.length) return [];
  return tx.$queryRaw<Review[]>`
    WITH eligible AS (
    SELECT r.device_id AS device,r.external_id AS external,r.xmin::text AS version,
      r.occurred_at AS at, owners.strong_contact=owners.weak_contact AS ready,
      digits,r.type::text AS channel,CASE WHEN qr THEN e#>>'{Chat,JID}' END AS jid
    FROM inbound_review r
    JOIN device d ON d.id=r.device_id AND d.account_id=r.account_id
      AND d.deleted_at IS NULL AND NOT d.is_notifier
    CROSS JOIN LATERAL (SELECT r.envelope::json AS e, r.type='WHATSAPP' AS qr) data
    CROSS JOIN LATERAL (SELECT
      CASE WHEN qr THEN split_part(e#>>'{Chat,JID}','@',1) ELSE e#>>'{from,bsuid}' END AS strong,
      nullif(regexp_replace(CASE WHEN qr THEN e#>>'{Chat,Phone}' ELSE e#>>'{from,phone}' END,'[^0-9]','','g'),'') AS digits) keys
    CROSS JOIN LATERAL person_live_contacts(r.account_id,chat_channel(r.type),
      (CASE WHEN qr THEN 'LID' ELSE 'BSUID' END)::messaging_identifier_type,
      device_identity_scope(r.device_id),strong,'PHONE',digits,digits) owners
    WHERE r.account_id=${accountId} AND r.type::text=ANY(${[...channels]}::text[])
      AND r.type IN ('WHATSAPP','WHATSAPP_OFFICIAL')
      AND r.reason='identity_conflict' AND r.created_at>now()-interval '720 hours'
      AND digits IS NOT NULL AND strong IS NOT NULL
      AND CASE WHEN qr THEN e->>'WaID'=r.external_id AND e#>>'{Chat,JID}' LIKE '%@lid' AND e->>'FromMe'='false' AND e->>'Historic'='false'
        ELSE e->>'waMessageId'=r.external_id AND e->>'opensWindow'='true' AND e->>'error' IS NULL END
      AND owners.strong_contact IS NOT NULL AND owners.weak_contact IS NOT NULL
      AND (owners.strong_contact=ANY(${ids}::text[]) OR owners.weak_contact=ANY(${ids}::text[]))
      AND NOT EXISTS (
        SELECT 1 FROM chat gone WHERE gone.account_id=r.account_id AND gone.device_id=r.device_id
        AND gone.deleted_at IS NOT NULL AND gone.contact_id IN (owners.strong_contact,owners.weak_contact)
        AND (gone.deleted_at>=r.created_at OR NOT EXISTS (
          SELECT 1 FROM chat live WHERE live.account_id=r.account_id AND live.device_id=r.device_id
          AND live.contact_id=owners.strong_contact AND live.deleted_at IS NULL)))
      AND NOT EXISTS (
        SELECT 1 FROM chat destination WHERE qr AND destination.account_id=r.account_id
        AND destination.device_id=r.device_id AND destination.deleted_at IS NULL
        AND destination.contact_id IN (owners.strong_contact,owners.weak_contact)
        AND destination.jid<>e#>>'{Chat,JID}'
        AND destination.jid<>ALL(ARRAY(SELECT n||'@s.whatsapp.net' FROM unnest(phone_forms(digits)) n)))
      AND NOT EXISTS (
        SELECT 1 FROM chat other WHERE other.account_id=r.account_id AND other.device_id=r.device_id
        AND other.jid=e#>>'{Chat,JID}' AND (other.deleted_at IS NOT NULL OR other.contact_id IS DISTINCT FROM owners.strong_contact))
      ${
        ids.length === 2
          ? Prisma.sql`AND owners.strong_contact<>owners.weak_contact
           AND owners.strong_contact=ANY(${ids}::text[]) AND owners.weak_contact=ANY(${ids}::text[])`
          : Prisma.empty
      }
      AND CASE WHEN owners.strong_contact<>owners.weak_contact THEN
        (r.strong_contact_id=owners.strong_contact AND r.phone_contact_id=owners.weak_contact)
        OR (r.strong_contact_id IS NULL AND r.phone_contact_id IS NULL AND EXISTS (
          SELECT FROM messaging_identity old_phone JOIN messaging_identity a ON a.account_id=old_phone.account_id
          WHERE old_phone.account_id=r.account_id AND old_phone.channel=chat_channel(r.type) AND old_phone.scope=''
          AND old_phone.contact_id=owners.weak_contact AND old_phone.identifier_type='PHONE'
          AND old_phone.external_id=ANY(phone_forms(digits)) AND old_phone.updated_at<=r.created_at
          AND a.contact_id=owners.strong_contact AND a.channel=old_phone.channel AND a.scope=device_identity_scope(r.device_id)
          AND a.identifier_type::text=CASE WHEN qr THEN 'LID' ELSE 'BSUID' END AND a.external_id=strong
          AND a.updated_at<=r.created_at))
      ELSE EXISTS (
        SELECT 1 FROM contact_merge m WHERE m.account_id=r.account_id AND m.kind='MERGE'
          AND m.actor_user_id IS NOT NULL AND m.into_contact_id=owners.strong_contact AND m.created_at>=r.created_at
          AND ((r.strong_contact_id IN (m.from_contact_id,m.into_contact_id)
            AND r.phone_contact_id IN (m.from_contact_id,m.into_contact_id))
            -- Older rows have no pair. Require channel evidence on opposite
            -- sides of this exact merge, predating the hold. An editable
            -- contact.phone_id or an unrelated merge is never sufficient.
            OR (r.strong_contact_id IS NULL AND r.phone_contact_id IS NULL AND EXISTS (
              SELECT FROM messaging_identity a JOIN messaging_identity b
                ON b.account_id=a.account_id AND b.contact_id=a.contact_id
              WHERE a.account_id=r.account_id AND a.contact_id=m.into_contact_id
                AND a.channel=chat_channel(r.type) AND a.scope=device_identity_scope(r.device_id)
                AND a.identifier_type::text=CASE WHEN qr THEN 'LID' ELSE 'BSUID' END AND a.external_id=strong
                AND b.identifier_type='PHONE' AND b.scope='' AND b.external_id=ANY(phone_forms(digits))
                AND (b.channel=a.channel OR (
                  -- Original cross-channel handover: require both channels,
                  -- the unchanged canonical phone and a newly verified
                  -- address on the receiving device after the explicit merge.
                  a.id=ANY(m.identity_ids) AND a.channel='WHATSAPP_WEB'
                  AND 'WHATSAPP_OFFICIAL'=ANY(${[...channels]}::text[]) AND b.channel='WHATSAPP_CLOUD'
                  AND EXISTS (SELECT FROM contact holder JOIN phone p ON p.id=holder.phone_id AND p.account_id=holder.account_id
                    JOIN messaging_identity verified ON verified.account_id=holder.account_id AND verified.contact_id=holder.id
                    WHERE holder.account_id=r.account_id AND holder.id=m.into_contact_id AND holder.deleted_at IS NULL
                      AND p.owner_type='CONTACT' AND p.e164='+'||phone_dialable(digits) AND p.updated_at<=r.created_at
                      AND p.created_at=b.created_at AND holder.source='CHANNEL'
                      AND NOT EXISTS (SELECT FROM account_event log WHERE log.account_id=holder.account_id
                        AND log.contact_id=holder.id AND log.type='contact.updated'
                        AND log.created_at>r.created_at AND log.payload->'fields' ? 'phone')
                      AND verified.channel=a.channel AND verified.identifier_type='PHONE' AND verified.scope=''
                      AND verified.external_id=ANY(phone_forms(digits)) AND verified.created_at>=m.created_at)))
                AND a.created_at<=r.created_at AND b.created_at<=r.created_at
                -- A later merge overwrites updated_at. It must not erase
                -- evidence that either identity changed hands after the hold.
                AND NOT EXISTS (SELECT FROM contact_merge intervening
                  WHERE intervening.account_id=m.account_id AND intervening.id<>m.id
                    AND intervening.created_at>=r.created_at
                    AND intervening.identity_ids && ARRAY[a.id,b.id])
                AND (a.id=ANY(m.identity_ids))<>(b.id=ANY(m.identity_ids))
                AND (a.updated_at<=r.created_at OR a.updated_at=m.created_at)
                AND (b.updated_at<=r.created_at OR b.updated_at=m.created_at)))))
      END
    ), counted AS (
      SELECT eligible.*,
        (count(*) FILTER (WHERE ready) OVER ())::int AS "readyCount",
        (count(*) FILTER (WHERE NOT ready) OVER ())::int AS "pendingCount"
      FROM eligible
    )
    SELECT counted.* FROM counted
    JOIN inbound_review r ON r.account_id=${accountId} AND r.device_id=counted.device
      AND r.external_id=counted.external AND r.xmin::text=counted.version
    ORDER BY ready DESC,r.device_id,r.occurred_at,r.external_id
    LIMIT 50 ${lock ? Prisma.sql`FOR UPDATE OF r` : Prisma.empty}`;
}

// Never resolve the old envelope as a fresh identity claim. Save to the
// verified, live chat only. Dequeue and publish in the same transaction.
export async function recoverHeld(
  tx: Tx,
  accountId: string,
  id: string,
  rows: Review[],
) {
  const events = [];

  for (const row of rows) {
    const { device, external, at } = row;
    const existing = await existingInbound(tx, accountId, device, external);
    // A second device can be seeing this confirmed pair for the first time.
    // Check the actual delivery address for every message before attaching it.
    const chat = await tx.chat.findFirst({
      where: {
        account_id: accountId,
        device_id: device,
        contact_id: id,
        deleted_at: null,
        is_group: false,
      },
      select: { id: true, jid: true },
    });
    if (chat && chat.jid !== row.jid) {
      const digits = chat.jid?.match(/^(\d+)@s\.whatsapp\.net$/)?.[1];
      if (!row.jid || !isSamePhone(digits, row.digits))
        throw new ConflictError("Different chat address");
      await tx.chat.update({
        where: { id: chat.id, account_id: accountId, deleted_at: null },
        data: { jid: row.jid },
      });
    }
    const target =
      chat?.id ??
      (
        await tx.chat.create({
          data: {
            account_id: accountId,
            device_id: device,
            type: row.channel,
            contact_id: id,
            jid: row.jid,
          },
          select: { id: true },
        })
      ).id;
    if (existing) {
      // A QR history sync may already have imported this provider ID.
      if (existing.chat_id !== target)
        throw new ConflictError("Delivery changed");
      await tx.$executeRaw`DELETE FROM inbound_review WHERE account_id=${accountId} AND device_id=${device} AND external_id=${external} AND xmin::text=${row.version}`;
      continue;
    }
    const messageId = randomUUID();
    const [saved] = await tx.$queryRaw<
      { chat: string; jid: string | null; kind: string; official: boolean }[]
    >`
      WITH source AS (
        SELECT c.id AS chat,c.jid,r.envelope::json AS e,r.type='WHATSAPP' AS qr
        FROM inbound_review r JOIN chat c ON c.device_id=r.device_id AND c.account_id=r.account_id
        WHERE r.account_id=${accountId} AND r.device_id=${device} AND r.external_id=${external}
          AND r.xmin::text=${row.version} AND r.reason='identity_conflict'
          AND c.id=${target} AND c.contact_id=${id} AND c.deleted_at IS NULL AND NOT c.is_group
        FOR UPDATE OF c,r
      ), inserted AS (
        INSERT INTO message (id,account_id,device_id,chat_id,wa_message_id,type,content_type,
          content,raw,sender_jid,sender_name,has_media,media_mime_type,media_size,media_status,
          is_forwarded,reply_to_message_id,occurred_at,created_at)
        SELECT ${messageId},${accountId},${device},chat,${external},'INBOUND',
          (CASE WHEN qr THEN e->>'Type' ELSE e->>'type' END)::message_content_type,
          CASE WHEN qr THEN e->>'Content' ELSE (e->'content')::text END,
          CASE WHEN qr THEN e->>'Raw' ELSE (e->'raw')::text END,
          CASE WHEN qr THEN e->>'SenderJID' END,
          CASE WHEN qr THEN nullif(e->>'SenderName','') ELSE e#>>'{from,name}' END,
          media,CASE WHEN qr THEN nullif(e->>'MediaMime','') ELSE e#>>'{media,mimeType}' END,
          CASE WHEN qr AND (e->>'MediaSize')::numeric BETWEEN 1 AND 2147483647 THEN (e->>'MediaSize')::integer END,
          CASE WHEN media THEN 'PENDING'::media_status END,
          (CASE WHEN qr THEN e->>'IsForwarded' ELSE e->>'isForwarded' END)::boolean,
          (SELECT m.id FROM message m WHERE m.account_id=${accountId} AND m.chat_id=s.chat
            AND m.wa_message_id=CASE WHEN qr THEN nullif(e->>'ReplyToWaID','') ELSE e->>'replyToWaMessageId' END),
          ${at},clock_timestamp()
        FROM source s CROSS JOIN LATERAL (SELECT CASE WHEN qr THEN (e->>'HasMedia')::boolean
          ELSE e->>'media' IS NOT NULL END AS media) flags
        RETURNING content_type
      ) SELECT chat,jid,content_type::text AS kind,NOT qr AS official FROM inserted,source`;
    const parsed = inboundType.safeParse(saved?.kind);
    if (!saved || !parsed.success)
      throw new ConflictError("Delivery unavailable");
    await tx.$executeRaw`UPDATE chat SET last_message_at=greatest(last_message_at,${at}::timestamp),
      last_inbound_at=greatest(last_inbound_at,${at}::timestamp),
      close_window_at=CASE WHEN ${saved.official} THEN greatest(close_window_at,${at}::timestamp + interval '24 hours') ELSE close_window_at END
      WHERE id=${saved.chat} AND account_id=${accountId}`;
    await recordChatActivity(tx, {
      chatId: saved.chat,
      direction: "INBOUND",
      contentType: saved.kind,
      waMessageId: external,
      occurredAt: at,
    });
    await tx.$executeRaw`DELETE FROM inbound_review WHERE account_id=${accountId} AND device_id=${device} AND external_id=${external}`;
    events.push({
      device,
      payload: {
        messageId,
        chatId: saved.chat,
        chatJid: saved.jid,
        messageType: parsed.data,
      },
    });
  }
  for (const event of events)
    await appendDeviceEvent(
      tx,
      event.device,
      "message.received",
      event.payload,
    );
}
